import { randomUUID } from "node:crypto";
import { createSession } from "@/lib/auth";
import { getPool } from "@/lib/db";
import {
  executeDbQuery,
  executeRpc,
  removeUploadedFiles,
  saveUploadedFile,
} from "@/lib/mysql-query.server";
import { hashPassword } from "@/lib/password.server";
import type {
  FilterOperator,
  QueryAction,
  QueryDescriptor,
  QueryFilter,
  QueryOrder,
  QueryResult,
} from "@/lib/query-types";
import type { Database } from "@/lib/supabase-types";

type TableName = keyof Database["public"]["Tables"];
type TableRow<T extends string> = T extends TableName
  ? Database["public"]["Tables"][T]["Row"]
  : any;

class AdminQueryBuilder<Row extends Record<string, any> = Record<string, any>, Result = Row[]>
  implements PromiseLike<QueryResult<Result>>
{
  private action: QueryAction = "select";
  private selectCols = "*";
  private returnSelect: string | null = null;
  private filters: QueryFilter[] = [];
  private orderBy: QueryOrder | null = null;
  private limitVal: number | null = null;
  private offsetVal: number | null = null;
  private isCount = false;
  private isHead = false;
  private isSingle = false;
  private isMaybeSingle = false;
  private payload: unknown = null;

  constructor(private readonly table: string) {}

  select<NewResult = Row[]>(
    columns = "*",
    opts?: { count?: "exact"; head?: boolean },
  ): AdminQueryBuilder<Row, NewResult> {
    if (this.action === "insert" || this.action === "update" || this.action === "upsert") {
      this.returnSelect = columns;
    } else {
      this.action = opts?.count === "exact" && opts?.head ? "count" : "select";
      this.selectCols = columns;
    }
    if (opts?.count === "exact") {
      this.isCount = true;
      this.isHead = opts.head ?? false;
    }
    return this as unknown as AdminQueryBuilder<Row, NewResult>;
  }

  private addFilter(column: string, operator: FilterOperator, value: unknown): this {
    this.filters.push({ column, operator, value });
    return this;
  }

  eq(column: string, value: unknown): this {
    return this.addFilter(column, "eq", value);
  }
  neq(column: string, value: unknown): this {
    return this.addFilter(column, "neq", value);
  }
  ilike(column: string, value: unknown): this {
    return this.addFilter(column, "ilike", value);
  }
  like(column: string, value: unknown): this {
    return this.addFilter(column, "like", value);
  }
  in(column: string, values: unknown[]): this {
    return this.addFilter(column, "in", values);
  }
  is(column: string, value: unknown): this {
    return this.addFilter(column, "is", value);
  }
  gte(column: string, value: unknown): this {
    return this.addFilter(column, "gte", value);
  }
  lte(column: string, value: unknown): this {
    return this.addFilter(column, "lte", value);
  }
  gt(column: string, value: unknown): this {
    return this.addFilter(column, "gt", value);
  }
  lt(column: string, value: unknown): this {
    return this.addFilter(column, "lt", value);
  }

  order(column: string, opts?: { ascending?: boolean }): this {
    this.orderBy = { column, ascending: opts?.ascending ?? true };
    return this;
  }

  limit(n: number): this {
    this.limitVal = n;
    return this;
  }

  range(from: number, to: number): this {
    this.offsetVal = from;
    this.limitVal = Math.max(0, to - from + 1);
    return this;
  }

  single(): AdminQueryBuilder<Row, Row> {
    this.isSingle = true;
    this.limitVal = 1;
    return this as unknown as AdminQueryBuilder<Row, Row>;
  }

  maybeSingle(): AdminQueryBuilder<Row, Row | null> {
    this.isMaybeSingle = true;
    this.limitVal = 1;
    return this as unknown as AdminQueryBuilder<Row, Row | null>;
  }

  insert(data: Record<string, any> | Record<string, any>[]): AdminQueryBuilder<Row, null> {
    this.action = "insert";
    this.payload = data;
    return this as unknown as AdminQueryBuilder<Row, null>;
  }

  update(data: Record<string, any>): AdminQueryBuilder<Row, null> {
    this.action = "update";
    this.payload = data;
    return this as unknown as AdminQueryBuilder<Row, null>;
  }

  upsert(data: Record<string, any> | Record<string, any>[]): AdminQueryBuilder<Row, null> {
    this.action = "upsert";
    this.payload = data;
    return this as unknown as AdminQueryBuilder<Row, null>;
  }

  delete(): AdminQueryBuilder<Row, null> {
    this.action = "delete";
    return this as unknown as AdminQueryBuilder<Row, null>;
  }

  private toDescriptor(): QueryDescriptor {
    return {
      table: this.table,
      action: this.action,
      selectCols: this.selectCols,
      returnSelect: this.returnSelect,
      filters: this.filters,
      orderBy: this.orderBy,
      limitVal: this.limitVal,
      offsetVal: this.offsetVal,
      isCount: this.isCount,
      isHead: this.isHead,
      isSingle: this.isSingle,
      isMaybeSingle: this.isMaybeSingle,
      payload: this.payload,
    };
  }

  then<TResult1 = QueryResult<Result>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<Result>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return executeDbQuery(this.toDescriptor()).then(
      onfulfilled as ((value: QueryResult<any>) => TResult1 | PromiseLike<TResult1>) | undefined,
      onrejected,
    );
  }
}

class RpcBuilder<T = any> implements PromiseLike<QueryResult<T>> {
  private singleMode = false;

  constructor(
    private readonly fnName: string,
    private readonly args: Record<string, any> = {},
  ) {}

  maybeSingle(): RpcBuilder<Record<string, any> | null> {
    this.singleMode = true;
    return this as unknown as RpcBuilder<Record<string, any> | null>;
  }

  single(): RpcBuilder<Record<string, any>> {
    this.singleMode = true;
    return this as unknown as RpcBuilder<Record<string, any>>;
  }

  then<TResult1 = QueryResult<T>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return executeRpc(this.fnName, this.args)
      .then((res) => {
        const data = this.singleMode && Array.isArray(res) ? (res[0] ?? null) : res;
        return { data, error: null, count: null } as QueryResult<T>;
      })
      .catch((err) => ({
        data: null as T,
        error: { message: err instanceof Error ? err.message : String(err) },
        count: null,
      }))
      .then(onfulfilled, onrejected);
  }
}

function getBaseUrl(): string {
  return (process.env["APP_BASE_URL"] || "https://kelvonix.com").replace(/\/$/, "");
}

export const supabaseAdmin = {
  from<T extends TableName | (string & {})>(table: T) {
    return new AdminQueryBuilder<TableRow<T>>(table);
  },

  rpc(fnName: string, args: Record<string, any> = {}) {
    return new RpcBuilder(fnName, args);
  },

  storage: {
    from(bucket: string) {
      return {
        async createSignedUrl(filePath: string, _expiresIn?: number) {
          const clean = filePath.replace(/^\/+/, "");
          const encoded = clean.split("/").map(encodeURIComponent).join("/");
          return {
            data: {
              signedUrl: `${getBaseUrl()}/api/storage/file?bucket=${encodeURIComponent(bucket)}&path=${encoded}`,
              token: clean,
            },
            error: null as { message: string } | null,
          };
        },
        async createSignedUploadUrl(filePath: string) {
          const clean = filePath.replace(/^\/+/, "");
          return {
            data: {
              signedUrl: `${getBaseUrl()}/api/storage/upload?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(clean)}`,
              token: clean,
              path: clean,
            },
            error: null as { message: string } | null,
          };
        },
        getPublicUrl(filePath: string) {
          const clean = filePath.replace(/^\/+/, "");
          return {
            data: {
              publicUrl: `${getBaseUrl()}/api/storage/file?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(clean)}`,
            },
          };
        },
        async upload(
          filePath: string,
          body: Uint8Array | Buffer | Blob,
          _opts?: { contentType?: string; upsert?: boolean },
        ) {
          try {
            const bytes =
              body instanceof Uint8Array
                ? body
                : Buffer.isBuffer(body)
                  ? body
                  : new Uint8Array(await body.arrayBuffer());
            const savedPath = await saveUploadedFile(bucket, filePath, bytes);
            return { data: { path: savedPath }, error: null as { message: string } | null };
          } catch (err) {
            return {
              data: null,
              error: { message: err instanceof Error ? err.message : String(err) },
            };
          }
        },
        async remove(paths: string[]) {
          await removeUploadedFiles(bucket, paths);
          return { error: null as { message: string } | null };
        },
      };
    },
  },

  channel(_name: string) {
    const ch = {
      on: () => ch,
      subscribe: (cb?: (status: string) => void) => {
        cb?.("SUBSCRIBED");
        return ch;
      },
    };
    return ch;
  },

  removeChannel(_channel: unknown) {},

  auth: {
    admin: {
      async createUser(attrs: {
        email: string;
        password: string;
        email_confirm?: boolean;
        user_metadata?: Record<string, any>;
      }) {
        try {
          const pool = getPool();
          const email = attrs.email.trim().toLowerCase();
          const [existing] = await pool.query(
            "SELECT id FROM `users` WHERE LOWER(email) = ? LIMIT 1",
            [email],
          );
          if ((existing as any[]).length > 0) {
            return {
              data: { user: null },
              error: Object.assign(new Error("User already registered"), {
                status: 422,
                code: "email_exists",
              }),
            };
          }
          const id: string = randomUUID();
          const pwHash = hashPassword(attrs.password);
          await pool.query(
            "INSERT INTO `users` (`id`, `email`, `password_hash`, `role`, `created_at`) VALUES (?, ?, ?, 'user', NOW())",
            [id, email, pwHash],
          );
          return { data: { user: { id, email } }, error: null };
        } catch (err) {
          return {
            data: { user: null },
            error: err instanceof Error ? err : new Error(String(err)),
          };
        }
      },

      async updateUserById(
        uid: string,
        attrs: {
          email?: string;
          password?: string;
          email_confirm?: boolean;
          user_metadata?: Record<string, any>;
        },
      ) {
        try {
          const pool = getPool();
          if (attrs.password) {
            await pool.query("UPDATE `users` SET `password_hash` = ? WHERE `id` = ?", [
              hashPassword(attrs.password),
              uid,
            ]);
          }
          if (attrs.email) {
            await pool.query("UPDATE `users` SET `email` = ? WHERE `id` = ?", [
              attrs.email.trim().toLowerCase(),
              uid,
            ]);
          }
          return { error: null };
        } catch (err) {
          return { error: err instanceof Error ? err : new Error(String(err)) };
        }
      },

      async listUsers(_opts?: { page?: number; perPage?: number }) {
        try {
          const pool = getPool();
          const [rows] = await pool.query(
            "SELECT `id`, `email`, `role`, `created_at` FROM `users`",
          );
          return { data: { users: rows as any[] }, error: null };
        } catch (err) {
          return {
            data: { users: [] },
            error: err instanceof Error ? err : new Error(String(err)),
          };
        }
      },

      async generateLink(opts: {
        type: string;
        email: string;
        options?: { redirectTo?: string };
      }) {
        try {
          const pool = getPool();
          const email = opts.email.trim().toLowerCase();
          const [rows] = await pool.query(
            "SELECT `id`, `email`, `role` FROM `users` WHERE LOWER(email) = ? LIMIT 1",
            [email],
          );
          const user = (rows as Array<{ id: string; email: string; role: string }>)[0];
          if (!user) {
            return { data: null, error: new Error("User not found") };
          }
          const code = await createSession({ id: user.id, email: user.email, role: user.role });
          const base = opts.options?.redirectTo || `${getBaseUrl()}/reset-password`;
          const sep = base.includes("?") ? "&" : "?";
          return {
            data: {
              properties: {
                action_link: `${base}${sep}code=${encodeURIComponent(code)}`,
              },
            },
            error: null,
          };
        } catch (err) {
          return {
            data: null,
            error: err instanceof Error ? err : new Error(String(err)),
          };
        }
      },
    },
  },
};
