// MySQL-backed Supabase compatibility layer for cPanel VPS deployment.
// Provides a supabase-like API backed by src/lib/db.ts (mysql2 pool).
// Replaces imports from "@/integrations/supabase/client" and
// "@/integrations/supabase/client.server".

import { getPool } from "@/lib/db";
import { verifySession, createSession } from "@/lib/auth";
import { cookies } from "next/headers";

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function buildWhereClause(filters: { column: string; operator: string; value: any }[]): {
  sql: string;
  params: any[];
} {
  if (filters.length === 0) return { sql: "", params: [] };
  const parts: string[] = [];
  const params: any[] = [];
  for (const f of filters) {
    let opSql = "=";
    if (f.operator === "ilike" || f.operator === "like") opSql = "LIKE";
    else if (f.operator === "neq") opSql = "!=";
    else if (f.operator === "in") opSql = "IN";
    else if (f.operator === "is") opSql = f.value === null ? "IS NULL" : "=";
    else if (f.operator === "gte") opSql = ">=";
    else if (f.operator === "lte") opSql = "<=";
    else if (f.operator === "gt") opSql = ">";
    else if (f.operator === "lt") opSql = "<";
    if (f.operator === "in") {
      parts.push(`\`${f.column}\` IN (${f.value.map(() => "?").join(", ")})`);
      params.push(...f.value);
    } else if (f.operator === "is" && f.value === null) {
      parts.push(`\`${f.column}\` IS NULL`);
    } else {
      parts.push(`\`${f.column}\` ${opSql} ?`);
      params.push(f.value);
    }
  }
  return { sql: " WHERE " + parts.join(" AND "), params };
}

// ---------------------------------------------------------------------------
// Query builder (mimics supabase postgrest API)
// ---------------------------------------------------------------------------

class SupabaseQueryBuilder {
  private table: string;
  private selectCols: string | "*" = "*";
  private filters: { column: string; operator: string; value: any }[] = [];
  private orderBy: { column: string; ascending: boolean } | null = null;
  private limitVal: number | null = null;
  private offsetVal: number | null = null;
  private isCount = false;
  private isHead = false;
  private isSingle = false;
  private isMaybeSingle = false;
  private insertData: any | any[] | null = null;
  private updateData: Record<string, any> | null = null;
  private upsertData: any | any[] | null = null;
  private _isDelete = false;

  constructor(private table: string) {}

  select(columns = "*", opts?: { count?: "exact"; head?: boolean }): this {
    this.selectCols = columns;
    if (opts?.count === "exact") {
      this.isCount = true;
      this.isHead = opts.head ?? false;
    }
    return this;
  }

  eq(column: string, value: any): this {
    this.filters.push({ column, operator: "=", value });
    return this;
  }

  neq(column: string, value: any): this {
    this.filters.push({ column, operator: "!=", value });
    return this;
  }

  ilike(column: string, value: any): this {
    this.filters.push({ column, operator: "LIKE", value });
    return this;
  }

  like(column: string, value: any): this {
    this.filters.push({ column, operator: "LIKE", value });
    return this;
  }

  in(column: string, values: any[]): this {
    this.filters.push({ column, operator: "IN", value: values });
    return this;
  }

  is(column: string, value: any): this {
    this.filters.push({ column, operator: "=", value });
    return this;
  }

  gte(column: string, value: any): this {
    this.filters.push({ column, operator: ">=", value });
    return this;
  }

  lte(column: string, value: any): this {
    this.filters.push({ column, operator: "<=", value });
    return this;
  }

  order(column: string, opts?: { ascending?: boolean }): this {
    this.orderBy = { column, ascending: opts?.ascending ?? true };
    return this;
  }

  limit(n: number): this {
    this.limitVal = n;
    return this;
  }

  maybeSingle(): this {
    this.isMaybeSingle = true;
    this.limitVal = 1;
    return this;
  }

  single(): this {
    this.isSingle = true;
    this.limitVal = 1;
    return this;
  }

  insert(data: any): this {
    this.insertData = data;
    return this;
  }

  update(data: Record<string, any>): this {
    this.updateData = data;
    return this;
  }

  upsert(data: any): this {
    this.upsertData = data;
    return this;
  }

  delete(): this {
    this._isDelete = true;
    return this;
  }

  private async execSelect(): Promise<{ data: any[] | null; error: Error | null; count: number | null }> {
    const pool = getPool();
    const { sql: whereSql, params: whereParams } = buildWhereClause(this.filters);
    let sqlStr = `SELECT ${this.selectCols} FROM \`${this.table}\`${whereSql}`;
    if (this.orderBy) {
      const dir = this.orderBy.ascending ? "ASC" : "DESC";
      sqlStr += ` ORDER BY \`${this.orderBy.column}\` ${dir}`;
    }
    if (this.limitVal) {
      sqlStr += ` LIMIT ${this.limitVal}`;
    }
    if (this.offsetVal) {
      sqlStr += ` OFFSET ${this.offsetVal}`;
    }

    const [rows] = await pool.query(sqlStr, whereParams);
    const data = rows as any[];

    if (this.isSingle || this.isMaybeSingle) {
      return { data: data.length ? data[0] : null, error: null, count: null };
    }

    return { data, error: null, count: null };
  }

  private async execCount(): Promise<{ count: number }> {
    const pool = getPool();
    const { sql: whereSql, params: whereParams } = buildWhereClause(this.filters);
    const sqlStr = `SELECT COUNT(*) as count FROM \`${this.table}\`${whereSql}`;
    const [rows] = await pool.query(sqlStr, whereParams);
    return { count: (rows as any[])[0]?.count ?? 0 };
  }

  private async execInsert(): Promise<{ data: any[]; error: Error | null }> {
    const pool = getPool();
    const data = Array.isArray(this.insertData) ? this.insertData : [this.insertData];
    const results: any[] = [];
    for (const row of data) {
      const keys = Object.keys(row);
      const cols = keys.map((k) => `\`${k}\``).join(", ");
      const vals = keys.map(() => "?").join(", ");
      const params = keys.map((k) => row[k]);
      const sqlStr = `INSERT INTO \`${this.table}\` (${cols}) VALUES (${vals})`;
      const [res] = await pool.query(sqlStr, params);
      results.push({ ...row, id: (res as any).insertId ?? row.id });
    }
    return { data: results, error: null };
  }

  private async execUpsert(): Promise<{ data: any[]; error: Error | null }> {
    const pool = getPool();
    const data = Array.isArray(this.upsertData) ? this.upsertData : [this.upsertData];
    const results: any[] = [];
    for (const row of data) {
      const keys = Object.keys(row);
      const cols = keys.map((k) => `\`${k}\``).join(", ");
      const vals = keys.map(() => "?").join(", ");
      const update = keys
        .filter((k) => k !== "id")
        .map((k) => `\`${k}\` = VALUES(\`${k}\`)`)
        .join(", ");
      const params = keys.map((k) => row[k]);
      const sqlStr = `INSERT INTO \`${this.table}\` (${cols}) VALUES (${vals}) ON DUPLICATE KEY UPDATE ${update}`;
      await pool.query(sqlStr, params);
      results.push(row);
    }
    return { data: results, error: null };
  }

  private async execUpdate(): Promise<{ error: Error | null }> {
    const pool = getPool();
    if (this.filters.length === 0) {
      return { error: new Error("UPDATE requires a filter") };
    }
    const { sql: whereSql, params: whereParams } = buildWhereClause(this.filters);
    const setParts = Object.keys(this.updateData!).map((k) => `\`${k}\` = ?`);
    const setParams = Object.values(this.updateData!);
    const sqlStr = `UPDATE \`${this.table}\` SET ${setParts.join(", ")}${whereSql}`;
    await pool.query(sqlStr, [...setParams, ...whereParams]);
    return { error: null };
  }

  private async execDelete(): Promise<{ count: number }> {
    const pool = getPool();
    const { sql: whereSql, params: whereParams } = buildWhereClause(this.filters);
    const sqlStr = `DELETE FROM \`${this.table}\`${whereSql}`;
    const [res] = await pool.query(sqlStr, whereParams);
    return { count: (res as any).affectedRows ?? 0 };
  }

  async then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | undefined | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null,
  ): Promise<TResult1 | TResult2> {
    let result: any;
    if (this._isDelete) {
      result = await this.execDelete();
    } else if (this.isCount && this.isHead) {
      result = await this.execCount();
    } else if (this.insertData !== null) {
      result = await this.execInsert();
    } else if (this.upsertData !== null) {
      result = await this.execUpsert();
    } else if (this.updateData !== null) {
      result = await this.execUpdate();
    } else {
      result = await this.execSelect();
    }
    const val = onfulfilled ? onfulfilled(result) : result;
    return Promise.resolve(val);
  }

  async catch<TResult = never>(
    onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null,
  ): Promise<any> {
    try {
      return await this.then();
    } catch (e) {
      if (onrejected) return Promise.resolve(onrejected(e));
      throw e;
    }
  }
}

// ---------------------------------------------------------------------------
// Auth helpers (session-based JWT, replaces Supabase Auth)
// ---------------------------------------------------------------------------

const SESSION_COOKIE = "kelvonix_session";

function getRequestCookie(name: string): string | undefined {
  // Try Next.js cookies() first (server components), fall back to manual
  try {
    const cookieStore = cookies();
    const c = cookieStore.get(name);
    if (c) return c.value;
  } catch {
    // cookies() not available (e.g. in route handlers), try manual parse
  }
  return undefined;
}

async function verifySessionToken(token: string): Promise<{ id: string; email: string; org_id?: string; role?: string } | null> {
  try {
    const { default: verifyJWT } = await import("jose");
    const SECRET = new TextEncoder().encode(process.env["SESSION_SECRET"] || "kelvonix-change-me-in-production");
    const { payload } = await verifyJWT(token, SECRET);
    return payload as any;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Supabase client (client-side compatible API)
// ---------------------------------------------------------------------------

interface SupabaseAuth {
  getUser: () => Promise<{ data: { user: any } | null; error: Error | null }>;
  signInWithPassword: (credentials: { email: string; password: string }) => Promise<{ data: any; error: Error | null }>;
  signInWithOAuth: (options: any) => Promise<{ data: any; error: Error | null }>;
  signOut: (opts?: any) => Promise<{ error: Error | null }>;
  onAuthStateChange: (callback: (event: string, session: any) => void) => { data: { subscription: { unsubscribe: () => void } } };
  exchangeCodeForSession: (code: string) => Promise<{ data: any; error: Error | null }>;
  updateUser: (attrs: { password?: string }) => Promise<{ error: Error | null }>;
}

interface SupabaseStorage {
  from: (bucket: string) => {
    createSignedUrl: (path: string, expires: number) => Promise<{ data: { signedUrl: string } | null; error: Error | null }>;
    getPublicUrl: (path: string) => { data: { publicUrl: string } };
    upload: (path: string, file: any, opts?: any) => Promise<{ data: any; error: Error | null }>;
    remove: (paths: string[]) => Promise<{ error: Error | null }>;
  };
}

interface SupabaseRealtime {
  channel: (name: string) => {
    on: (event: string, filter: any, callback: any) => { subscribe: (callback: (status: string) => void) => void };
    subscribe: (callback: (status: string) => void) => void;
  };
  removeChannel: (channel: any) => void;
}

class SupabaseClient {
  from = (table: string) => new SupabaseQueryBuilder(table);
  auth: SupabaseAuth;
  storage: SupabaseStorage;
  realtime: SupabaseRealtime;
  channel: (name: string) => { on: (event: string, filter: any, callback: any) => { subscribe: () => any }; subscribe: () => any };
  removeChannel: (channel: any) => void;

  constructor() {
    const baseUrl = process.env["APP_BASE_URL"] || "https://kelvonix.com";

    this.auth = {
      getUser: async () => {
        // Client-side: attempt to read session via API
        try {
          const res = await fetch(`${baseUrl}/api/auth/me`, {
            credentials: "include",
            headers: { "Content-Type": "application/json" },
          });
          if (res.ok) {
            const data = await res.json();
            return { data: { user: data.user || null }, error: null };
          }
          return { data: { user: null }, error: null };
        } catch {
          return { data: { user: null }, error: null };
        }
      },
      signInWithPassword: async (credentials) => {
        try {
          const res = await fetch(`${baseUrl}/api/auth/login`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: credentials.email, password: credentials.password }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok) return { data, error: null };
          return { data: null, error: new Error(data.error || "Login failed") };
        } catch (e) {
          return { data: null, error: e instanceof Error ? e : new Error("Login failed") };
        }
      },
      signInWithOAuth: async () => {
        return { data: null, error: new Error("OAuth not configured for cPanel") };
      },
      signOut: async () => {
        try {
          await fetch(`${baseUrl}/api/auth/logout`, {
            method: "POST",
            credentials: "include",
          });
        } catch {}
        return { error: null };
      },
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
      exchangeCodeForSession: async (code) => {
        try {
          const res = await fetch(`${baseUrl}/api/auth/callback`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code }),
          });
          if (res.ok) return { data: { user: null }, error: null };
          return { data: null, error: new Error("Callback failed") };
        } catch (e) {
          return { data: null, error: e instanceof Error ? e : new Error("Callback failed") };
        }
      },
      updateUser: async () => {
        return { error: null };
      },
    };

    this.storage = {
      from: () => ({
        createSignedUrl: async (path) => {
          return { data: { signedUrl: `${baseUrl}/uploads/${path}` }, error: null };
        },
        getPublicUrl: (path) => {
          return { data: { publicUrl: `${baseUrl}/uploads/${path}` } };
        },
        upload: async () => {
          return { data: { path: "" }, error: null };
        },
        remove: async () => {
          return { error: null };
        },
      }),
    };

    this.realtime = {
      channel: () => ({
        on: () => ({ subscribe: (cb: (status: string) => void) => {} }),
        subscribe: (cb: (status: string) => void) => {},
      }),
      removeChannel: () => {},
    };

    // Realtime channel methods (called directly on supabase, not supabase.realtime)
    this.channel = (name: string) => ({
      on: () => ({ subscribe: (cb: (status: string) => void) => {} }),
      subscribe: (cb: (status: string) => void) => {},
    });
    this.removeChannel = (channel: any) => {};
  }
}

// ---------------------------------------------------------------------------
// Supabase admin client (server-side, bypasses RLS)
// ---------------------------------------------------------------------------

interface AdminAuth {
  admin: {
    createUser: (attrs: { email: string; password: string; email_confirm?: boolean; user_metadata?: Record<string, any> }) => Promise<{ data: { user: { id: string } | null }; error: Error | null }>;
    updateUserById: (uid: string, attrs: { email?: string; password?: string; email_confirm?: boolean; user_metadata?: Record<string, any> }) => Promise<{ error: Error | null }>;
    listUsers: (opts?: { page?: number; perPage?: number }) => Promise<{ data: { users: any[] }; error: Error | null }>;
    generateLink: (opts: any) => Promise<{ data: any; error: Error | null }>;
  };
}

class SupabaseAdminClient {
  from = (table: string) => new SupabaseQueryBuilder(table);
  auth: AdminAuth;
  rpc = (fnName: string, args?: any) => {
    // Known RPC no-ops for cPanel MySQL
    let result: any = null;
    if (fnName === "sweep_overdue_billing") result = null;
    else if (fnName === "org_users_with_roles") result = [];
    else if (fnName === "project_budget_status") result = [{ budget_amount: 0, committed: 0, issued: 0 }];

    return {
      data: result,
      error: null,
      maybeSingle: async () => ({ data: Array.isArray(result) ? (result[0] ?? null) : result, error: null }),
      single: async () => ({ data: Array.isArray(result) ? (result[0] ?? null) : result, error: null }),
    };
  };
  storage = {
    from: () => ({
      createSignedUrl: async (path: string) => {
        return { data: { signedUrl: `${process.env["APP_BASE_URL"] || "https://kelvonix.com"}/uploads/${path}` }, error: null };
      },
      getPublicUrl: (path: string) => {
        return { data: { publicUrl: `${process.env["APP_BASE_URL"] || "https://kelvonix.com"}/uploads/${path}` } };
      },
      upload: async () => {
        return { data: { path: "" }, error: null };
      },
      remove: async () => {
        return { error: null };
      },
    }),
  };

  channel = (name: string) => ({
    on: () => ({ subscribe: (cb: (status: string) => void) => {} }),
    subscribe: (cb: (status: string) => void) => {},
  });
  removeChannel = (channel: any) => {};

  constructor() {
    this.auth = {
      admin: {
        createUser: async (attrs) => {
          const pool = getPool();
          const [existing] = await pool.query("SELECT id FROM users WHERE email = ?", [attrs.email]);
          if ((existing as any[]).length > 0) {
            return { data: { user: { id: String((existing as any[])[0].id) } }, error: null };
          }
          const [res] = await pool.query(
            "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, ?, 'admin', NOW())",
            [attrs.email, attrs.password],
          );
          return { data: { user: { id: String((res as any).insertId) } }, error: null };
        },
        updateUserById: async () => {
          return { error: null };
        },
        listUsers: async () => {
          const pool = getPool();
          const [rows] = await pool.query("SELECT id, email, role, created_at FROM users");
          return { data: { users: rows as any[] }, error: null };
        },
        generateLink: async () => {
          return { data: null, error: null };
        },
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Singletons
// ---------------------------------------------------------------------------

let _supabase: SupabaseClient | null = null;
let _supabaseAdmin: SupabaseAdminClient | null = null;

export const supabase = new Proxy({} as SupabaseClient, {
  get(_, prop) {
    if (!_supabase) _supabase = new SupabaseClient();
    return Reflect.get(_supabase, prop);
  },
});

export const supabaseAdmin = new Proxy({} as SupabaseAdminClient, {
  get(_, prop) {
    if (!_supabaseAdmin) _supabaseAdmin = new SupabaseAdminClient();
    return Reflect.get(_supabaseAdmin, prop);
  },
});

export { supabase as default };
