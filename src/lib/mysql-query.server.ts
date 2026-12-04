import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getPool } from "@/lib/db";
import type { QueryDescriptor, QueryFilter, QueryResult } from "@/lib/query-types";

const TABLES_WITHOUT_AUTO_ID = new Set(["org_po_sequences", "processed_webhook_events"]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;

function toMysqlDateTime(date: Date): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return (
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}.` +
    `${pad(date.getUTCMilliseconds(), 3)}`
  );
}

function sanitizeParam(val: unknown): unknown {
  if (val === undefined) return null;
  if (val === null) return null;
  if (val instanceof Date) return toMysqlDateTime(val);
  if (typeof val === "string" && ISO_DATE_RE.test(val)) {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) return toMysqlDateTime(parsed);
  }
  if (typeof val === "object" && !Buffer.isBuffer(val)) {
    return JSON.stringify(val);
  }
  return val;
}

function sanitizeIdentifier(name: string): string {
  if (!/^[a-zA-Z0-9_]+$/.test(name)) {
    throw new Error(`Invalid SQL identifier: ${name}`);
  }
  return `\`${name}\``;
}

interface RelationDef {
  type: "belongsTo" | "hasMany";
  targetTable: string;
  localKey: string;
  foreignKey: string;
}

const RELATIONS: Record<string, Record<string, RelationDef>> = {
  requisitions: {
    projects: { type: "belongsTo", targetTable: "projects", localKey: "project_id", foreignKey: "id" },
    requisition_items: {
      type: "hasMany",
      targetTable: "requisition_items",
      localKey: "id",
      foreignKey: "requisition_id",
    },
    approval_steps: {
      type: "hasMany",
      targetTable: "approval_steps",
      localKey: "id",
      foreignKey: "requisition_id",
    },
  },
  requisition_items: {
    requisitions: {
      type: "belongsTo",
      targetTable: "requisitions",
      localKey: "requisition_id",
      foreignKey: "id",
    },
  },
  approval_delegations: {
    profiles: {
      type: "belongsTo",
      targetTable: "profiles",
      localKey: "delegator_id",
      foreignKey: "id",
    },
  },
  quotes: {
    suppliers: { type: "belongsTo", targetTable: "suppliers", localKey: "supplier_id", foreignKey: "id" },
    quote_items: { type: "hasMany", targetTable: "quote_items", localKey: "id", foreignKey: "quote_id" },
  },
  rfqs: {
    requisitions: {
      type: "belongsTo",
      targetTable: "requisitions",
      localKey: "requisition_id",
      foreignKey: "id",
    },
    rfq_invitations: {
      type: "hasMany",
      targetTable: "rfq_invitations",
      localKey: "id",
      foreignKey: "rfq_id",
    },
    quotes: { type: "hasMany", targetTable: "quotes", localKey: "id", foreignKey: "rfq_id" },
  },
  rfq_invitations: {
    suppliers: { type: "belongsTo", targetTable: "suppliers", localKey: "supplier_id", foreignKey: "id" },
    rfqs: { type: "belongsTo", targetTable: "rfqs", localKey: "rfq_id", foreignKey: "id" },
  },
  purchase_orders: {
    suppliers: { type: "belongsTo", targetTable: "suppliers", localKey: "supplier_id", foreignKey: "id" },
    requisitions: {
      type: "belongsTo",
      targetTable: "requisitions",
      localKey: "requisition_id",
      foreignKey: "id",
    },
    po_line_items: {
      type: "hasMany",
      targetTable: "po_line_items",
      localKey: "id",
      foreignKey: "purchase_order_id",
    },
    delivery_receipts: {
      type: "hasMany",
      targetTable: "delivery_receipts",
      localKey: "id",
      foreignKey: "purchase_order_id",
    },
  },
  delivery_receipts: {
    purchase_orders: {
      type: "belongsTo",
      targetTable: "purchase_orders",
      localKey: "purchase_order_id",
      foreignKey: "id",
    },
    delivery_receipt_items: {
      type: "hasMany",
      targetTable: "delivery_receipt_items",
      localKey: "id",
      foreignKey: "delivery_receipt_id",
    },
  },
  invoices: {
    purchase_orders: {
      type: "belongsTo",
      targetTable: "purchase_orders",
      localKey: "purchase_order_id",
      foreignKey: "id",
    },
    invoice_items: {
      type: "hasMany",
      targetTable: "invoice_items",
      localKey: "id",
      foreignKey: "invoice_id",
    },
  },
};

interface ParsedRelation {
  fieldName: string;
  inner: boolean;
  selectExpr: string;
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of input) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseSelectExpression(expr: string): {
  columns: string[];
  relations: ParsedRelation[];
} {
  const tokens = splitTopLevelCommas(expr || "*");
  const columns: string[] = [];
  const relations: ParsedRelation[] = [];

  for (const token of tokens) {
    const relMatch = token.match(/^([a-zA-Z0-9_]+)(?:!([a-zA-Z0-9_]+))?\(([\s\S]*)\)$/);
    if (relMatch) {
      const fieldName = relMatch[1]!;
      const hint = relMatch[2] || "";
      const selectExpr = relMatch[3]!.trim() || "*";
      relations.push({
        fieldName,
        inner: hint === "inner",
        selectExpr,
      });
    } else {
      columns.push(token.trim());
    }
  }

  return { columns, relations };
}

function buildWhereClause(filters: QueryFilter[]): { sql: string; params: unknown[] } {
  if (filters.length === 0) return { sql: "", params: [] };
  const parts: string[] = [];
  const params: unknown[] = [];

  for (const f of filters) {
    const colSql = sanitizeIdentifier(f.column);
    if (f.operator === "in") {
      const arr = Array.isArray(f.value) ? f.value : [];
      if (arr.length === 0) {
        parts.push("1 = 0");
      } else {
        parts.push(`${colSql} IN (${arr.map(() => "?").join(", ")})`);
        params.push(...arr.map(sanitizeParam));
      }
    } else if (f.operator === "is") {
      if (f.value === null) {
        parts.push(`${colSql} IS NULL`);
      } else {
        parts.push(`${colSql} = ?`);
        params.push(sanitizeParam(f.value));
      }
    } else if (f.operator === "eq" && f.value === null) {
      parts.push(`${colSql} IS NULL`);
    } else if (f.operator === "neq" && f.value === null) {
      parts.push(`${colSql} IS NOT NULL`);
    } else if (f.operator === "ilike" || f.operator === "like") {
      parts.push(`LOWER(${colSql}) LIKE LOWER(?)`);
      params.push(sanitizeParam(f.value));
    } else {
      const opMap: Record<string, string> = {
        eq: "=",
        neq: "!=",
        gte: ">=",
        lte: "<=",
        gt: ">",
        lt: "<",
      };
      const opSql = opMap[f.operator] || "=";
      parts.push(`${colSql} ${opSql} ?`);
      params.push(sanitizeParam(f.value));
    }
  }

  return { sql: parts.length ? ` WHERE ${parts.join(" AND ")}` : "", params };
}

function buildSelectSql(columns: string[], ensureKeys: string[]): string {
  if (columns.length === 0 || columns.includes("*")) {
    return "*";
  }
  const set = new Set(columns);
  for (const k of ensureKeys) {
    if (k) set.add(k);
  }
  return Array.from(set).map(sanitizeIdentifier).join(", ");
}

async function hydrateRelations(
  parentTable: string,
  rows: Record<string, any>[],
  relations: ParsedRelation[],
  nestedFilters: Map<string, QueryFilter[]>,
): Promise<Record<string, any>[]> {
  if (rows.length === 0 || relations.length === 0) return rows;

  const tableRels = RELATIONS[parentTable] || {};
  let currentRows = rows;

  for (const rel of relations) {
    const def = tableRels[rel.fieldName];
    if (!def) continue;

    const keyValues = Array.from(
      new Set(currentRows.map((r) => r[def.localKey]).filter((v) => v !== null && v !== undefined)),
    );

    const parsedChild = parseSelectExpression(rel.selectExpr);
    const childFilters: QueryFilter[] = [
      ...(nestedFilters.get(rel.fieldName) || []),
    ];

    if (keyValues.length === 0) {
      for (const row of currentRows) {
        row[rel.fieldName] = def.type === "hasMany" ? [] : null;
      }
      if (rel.inner) {
        currentRows = [];
      }
      continue;
    }

    childFilters.push({ column: def.foreignKey, operator: "in", value: keyValues });
    const childEnsure = [def.foreignKey];
    const childTableRels = RELATIONS[def.targetTable] || {};
    for (const cr of parsedChild.relations) {
      const cdef = childTableRels[cr.fieldName];
      if (cdef) childEnsure.push(cdef.localKey);
    }

    const selectSql = buildSelectSql(parsedChild.columns, childEnsure);
    const { sql: whereSql, params } = buildWhereClause(childFilters);
    const pool = getPool();
    const [childRowsRaw] = await pool.query(
      `SELECT ${selectSql} FROM ${sanitizeIdentifier(def.targetTable)}${whereSql}`,
      params,
    );
    let childRows = childRowsRaw as Record<string, any>[];

    if (parsedChild.relations.length > 0) {
      childRows = await hydrateRelations(
        def.targetTable,
        childRows,
        parsedChild.relations,
        new Map(),
      );
    }

    if (def.type === "belongsTo") {
      const map = new Map<unknown, Record<string, any>>();
      for (const cr of childRows) {
        map.set(cr[def.foreignKey], cr);
      }
      for (const row of currentRows) {
        row[rel.fieldName] = map.get(row[def.localKey]) ?? null;
      }
      if (rel.inner) {
        currentRows = currentRows.filter((row) => row[rel.fieldName] !== null);
      }
    } else {
      const map = new Map<unknown, Record<string, any>[]>();
      for (const cr of childRows) {
        const key = cr[def.foreignKey];
        const list = map.get(key) || [];
        list.push(cr);
        map.set(key, list);
      }
      for (const row of currentRows) {
        row[rel.fieldName] = map.get(row[def.localKey]) ?? [];
      }
      if (rel.inner) {
        currentRows = currentRows.filter((row) => (row[rel.fieldName] as any[]).length > 0);
      }
    }
  }

  return currentRows;
}

export async function executeDbQuery(desc: QueryDescriptor): Promise<QueryResult<any>> {
  try {
    const pool = getPool();
    const tableSql = sanitizeIdentifier(desc.table);

    // Separate top-level filters from dotted relation filters (e.g. requisitions.project_id)
    const rootFilters: QueryFilter[] = [];
    const nestedFilters = new Map<string, QueryFilter[]>();
    for (const f of desc.filters) {
      if (f.column.includes(".")) {
        const [relName, col] = f.column.split(".", 2);
        if (relName && col) {
          const list = nestedFilters.get(relName) || [];
          list.push({ ...f, column: col });
          nestedFilters.set(relName, list);
        }
      } else {
        rootFilters.push(f);
      }
    }

    if (desc.action === "delete") {
      const { sql: whereSql, params } = buildWhereClause(rootFilters);
      const [res] = await pool.query(`DELETE FROM ${tableSql}${whereSql}`, params);
      return { data: null, error: null, count: (res as any).affectedRows ?? 0 };
    }

    if (desc.action === "count" || (desc.isCount && desc.isHead)) {
      const { sql: whereSql, params } = buildWhereClause(rootFilters);
      const [rows] = await pool.query(`SELECT COUNT(*) AS count FROM ${tableSql}${whereSql}`, params);
      const count = Number((rows as any[])[0]?.count ?? 0);
      return { data: null, error: null, count };
    }

    if (desc.action === "insert") {
      const inputRows = Array.isArray(desc.payload) ? desc.payload : [desc.payload];
      const inserted: Record<string, any>[] = [];
      for (const rawRow of inputRows) {
        const row = { ...(rawRow as Record<string, any>) };
        if (!TABLES_WITHOUT_AUTO_ID.has(desc.table) && row["id"] === undefined) {
          row["id"] = randomUUID();
        }
        const keys = Object.keys(row).filter((k) => row[k] !== undefined);
        const colsSql = keys.map(sanitizeIdentifier).join(", ");
        const placeholders = keys.map(() => "?").join(", ");
        const params = keys.map((k) => sanitizeParam(row[k]));
        await pool.query(`INSERT INTO ${tableSql} (${colsSql}) VALUES (${placeholders})`, params);
        inserted.push(row);
      }

      if (desc.returnSelect !== null) {
        const ids = inserted.map((r) => r["id"]).filter(Boolean);
        let fetched: Record<string, any>[] = inserted;
        if (ids.length > 0 && !TABLES_WITHOUT_AUTO_ID.has(desc.table)) {
          const { columns, relations } = parseSelectExpression(desc.returnSelect || "*");
          const tableRels = RELATIONS[desc.table] || {};
          const ensure = relations.map((r) => tableRels[r.fieldName]?.localKey || "").filter(Boolean);
          const selectSql = buildSelectSql(columns, ensure);
          const [rows] = await pool.query(
            `SELECT ${selectSql} FROM ${tableSql} WHERE \`id\` IN (${ids.map(() => "?").join(", ")})`,
            ids,
          );
          fetched = await hydrateRelations(desc.table, rows as Record<string, any>[], relations, nestedFilters);
        }
        if (desc.isSingle || desc.isMaybeSingle) {
          return { data: fetched[0] ?? null, error: null, count: null };
        }
        return { data: fetched, error: null, count: null };
      }
      return { data: null, error: null, count: null };
    }

    if (desc.action === "upsert") {
      const inputRows = Array.isArray(desc.payload) ? desc.payload : [desc.payload];
      const upserted: Record<string, any>[] = [];
      for (const rawRow of inputRows) {
        const row = { ...(rawRow as Record<string, any>) };
        if (!TABLES_WITHOUT_AUTO_ID.has(desc.table) && row["id"] === undefined) {
          row["id"] = randomUUID();
        }
        const keys = Object.keys(row).filter((k) => row[k] !== undefined);
        const colsSql = keys.map(sanitizeIdentifier).join(", ");
        const placeholders = keys.map(() => "?").join(", ");
        const updateCols = keys.filter((k) => k !== "id");
        const updateSql = updateCols.length
          ? updateCols.map((k) => `${sanitizeIdentifier(k)} = VALUES(${sanitizeIdentifier(k)})`).join(", ")
          : `${sanitizeIdentifier(keys[0]!)} = ${sanitizeIdentifier(keys[0]!)}`;
        const params = keys.map((k) => sanitizeParam(row[k]));
        await pool.query(
          `INSERT INTO ${tableSql} (${colsSql}) VALUES (${placeholders}) ON DUPLICATE KEY UPDATE ${updateSql}`,
          params,
        );
        upserted.push(row);
      }

      if (desc.returnSelect !== null) {
        if (desc.isSingle || desc.isMaybeSingle) {
          return { data: upserted[0] ?? null, error: null, count: null };
        }
        return { data: upserted, error: null, count: null };
      }
      return { data: null, error: null, count: null };
    }

    if (desc.action === "update") {
      if (rootFilters.length === 0) {
        return { data: null, error: { message: "UPDATE requires a filter" }, count: null };
      }
      const updateObj = (desc.payload || {}) as Record<string, unknown>;
      const keys = Object.keys(updateObj).filter((k) => updateObj[k] !== undefined);
      if (keys.length === 0) {
        return { data: null, error: null, count: null };
      }
      const { sql: whereSql, params: whereParams } = buildWhereClause(rootFilters);
      const setSql = keys.map((k) => `${sanitizeIdentifier(k)} = ?`).join(", ");
      const setParams = keys.map((k) => sanitizeParam(updateObj[k]));
      await pool.query(`UPDATE ${tableSql} SET ${setSql}${whereSql}`, [...setParams, ...whereParams]);

      if (desc.returnSelect !== null) {
        const { columns, relations } = parseSelectExpression(desc.returnSelect || "*");
        const tableRels = RELATIONS[desc.table] || {};
        const ensure = relations.map((r) => tableRels[r.fieldName]?.localKey || "").filter(Boolean);
        const selectSql = buildSelectSql(columns, ensure);
        const [rows] = await pool.query(`SELECT ${selectSql} FROM ${tableSql}${whereSql}`, whereParams);
        const hydrated = await hydrateRelations(
          desc.table,
          rows as Record<string, any>[],
          relations,
          nestedFilters,
        );
        if (desc.isSingle || desc.isMaybeSingle) {
          return { data: hydrated[0] ?? null, error: null, count: null };
        }
        return { data: hydrated, error: null, count: null };
      }
      return { data: null, error: null, count: null };
    }

    // SELECT
    const { columns, relations } = parseSelectExpression(desc.selectCols || "*");
    const tableRels = RELATIONS[desc.table] || {};
    const ensure = relations.map((r) => tableRels[r.fieldName]?.localKey || "").filter(Boolean);
    const selectSql = buildSelectSql(columns, ensure);
    const { sql: whereSql, params } = buildWhereClause(rootFilters);

    let sqlStr = `SELECT ${selectSql} FROM ${tableSql}${whereSql}`;
    if (desc.orderBy) {
      const dir = desc.orderBy.ascending ? "ASC" : "DESC";
      sqlStr += ` ORDER BY ${sanitizeIdentifier(desc.orderBy.column)} ${dir}`;
    }
    if (desc.limitVal !== null && Number.isFinite(desc.limitVal)) {
      sqlStr += ` LIMIT ${Math.max(0, Math.floor(desc.limitVal))}`;
    }
    if (desc.offsetVal !== null && Number.isFinite(desc.offsetVal)) {
      sqlStr += ` OFFSET ${Math.max(0, Math.floor(desc.offsetVal))}`;
    }

    const [rowsRaw] = await pool.query(sqlStr, params);
    let rows = await hydrateRelations(
      desc.table,
      rowsRaw as Record<string, any>[],
      relations,
      nestedFilters,
    );

    if (desc.isSingle || desc.isMaybeSingle) {
      return { data: rows[0] ?? null, error: null, count: null };
    }
    return { data: rows, error: null, count: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { data: null, error: { message }, count: null };
  }
}

export async function executeRpc(fnName: string, args: Record<string, any> = {}): Promise<any> {
  const pool = getPool();

  if (fnName === "sweep_overdue_billing") {
    await pool.query(
      "UPDATE `billing_invoices` SET `status` = 'overdue' WHERE `status` = 'issued' AND `due_date` < CURDATE()",
    );
    await pool.query(
      "UPDATE `organizations` o INNER JOIN `billing_invoices` bi ON bi.org_id = o.id SET o.status = 'overdue' WHERE bi.status = 'overdue' AND o.status = 'active'",
    );
    if (fnName === "next_po_number") {
    const orgId = args["p_org_id"];
    if (!orgId) throw new Error("p_org_id is required");
    const year = new Date().getUTCFullYear();
    await pool.query(
      "INSERT INTO `org_po_sequences` (`org_id`, `last_sequence_number`, `updated_at`) VALUES (?, 1, NOW()) ON DUPLICATE KEY UPDATE `last_sequence_number` = LAST_INSERT_ID(`last_sequence_number` + 1), `updated_at` = NOW()",
      [orgId],
    );
    const [seqRows] = await pool.query(
      "SELECT `last_sequence_number` FROM `org_po_sequences` WHERE `org_id` = ? LIMIT 1",
      [orgId],
    );
    const seq = Number((seqRows as any[])[0]?.last_sequence_number ?? 1);
    return `PO-${year}-${String(seq).padStart(6, "0")}`;
  }

  return null;
  }

  if (fnName === "org_users_with_roles") {
    const orgId = args["_org_id"];
    const roles: string[] | undefined = Array.isArray(args["_roles"]) ? args["_roles"] : undefined;
    if (!orgId) return [];
    let sql =
      "SELECT DISTINCT ur.user_id, p.email, p.full_name, ur.role FROM `user_roles` ur INNER JOIN `profiles` p ON p.id = ur.user_id WHERE ur.org_id = ?";
    const params: any[] = [orgId];
    if (roles && roles.length > 0) {
      sql += ` AND ur.role IN (${roles.map(() => "?").join(", ")})`;
      params.push(...roles);
    }
    const [rows] = await pool.query(sql, params);
    return rows;
  }

  if (fnName === "project_budget_status") {
    const projectId = args["_project_id"];
    if (!projectId) return [{ budget_amount: 0, committed: 0, issued: 0, remaining: 0 }];
    const [projRows] = await pool.query(
      "SELECT COALESCE(budget_amount, 0) AS budget_amount FROM `projects` WHERE id = ? LIMIT 1",
      [projectId],
    );
    const budgetAmount = Number((projRows as any[])[0]?.budget_amount ?? 0);

    const [reqRows] = await pool.query(
      "SELECT COALESCE(SUM(total_amount), 0) AS committed FROM `requisitions` WHERE project_id = ? AND status IN ('pending_approval', 'approved', 'rfq_sent', 'po_issued')",
      [projectId],
    );
    const committed = Number((reqRows as any[])[0]?.committed ?? 0);

    const [poRows] = await pool.query(
      "SELECT COALESCE(SUM(po.total_amount), 0) AS issued FROM `purchase_orders` po INNER JOIN `requisitions` r ON r.id = po.requisition_id WHERE r.project_id = ? AND po.status != 'cancelled'",
      [projectId],
    );
    const issued = Number((poRows as any[])[0]?.issued ?? 0);

    return [
      {
        budget_amount: budgetAmount,
        committed,
        issued,
        remaining: budgetAmount - committed,
      },
    ];
  }

  if (fnName === "next_po_number") {
    const orgId = args["p_org_id"];
    if (!orgId) throw new Error("p_org_id is required");
    const year = new Date().getUTCFullYear();
    await pool.query(
      "INSERT INTO `org_po_sequences` (`org_id`, `last_sequence_number`, `updated_at`) VALUES (?, 1, NOW()) ON DUPLICATE KEY UPDATE `last_sequence_number` = LAST_INSERT_ID(`last_sequence_number` + 1), `updated_at` = NOW()",
      [orgId],
    );
    const [seqRows] = await pool.query(
      "SELECT `last_sequence_number` FROM `org_po_sequences` WHERE `org_id` = ? LIMIT 1",
      [orgId],
    );
    const seq = Number((seqRows as any[])[0]?.last_sequence_number ?? 1);
    return `PO-${year}-${String(seq).padStart(6, "0")}`;
  }

  return null;
}

export function getUploadRoot(): string {
  return path.resolve(process.cwd(), process.env["UPLOAD_DIR"] || "uploads");
}

export function resolveSafeUploadPath(bucket: string, relPath: string): string {
  const safeBucket = bucket.replace(/[^a-zA-Z0-9_-]/g, "");
  const cleanRel = relPath.replace(/^\/+/, "");
  const root = getUploadRoot();
  const target = path.resolve(root, safeBucket, cleanRel);
  if (!target.startsWith(path.resolve(root, safeBucket) + path.sep) && target !== path.resolve(root, safeBucket)) {
    throw new Error("Invalid storage path");
  }
  return target;
}

export async function saveUploadedFile(
  bucket: string,
  relPath: string,
  bytes: Uint8Array,
): Promise<string> {
  const target = resolveSafeUploadPath(bucket, relPath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, bytes);
  return relPath.replace(/^\/+/, "");
}

export async function removeUploadedFiles(bucket: string, paths: string[]): Promise<void> {
  for (const p of paths) {
    try {
      const target = resolveSafeUploadPath(bucket, p);
      await fs.unlink(target);
    } catch {
      // Ignore missing files
    }
  }
}
