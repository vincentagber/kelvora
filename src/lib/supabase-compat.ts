// Browser-safe compatibility layer backed by /api/db, /api/auth/*, and /api/storage/*.
// Contains ZERO Node.js / MySQL imports so Vite client bundles remain clean.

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

function resolveApiUrl(path: string): string {
  if (typeof window !== "undefined") {
    return path;
  }
  const base =
    (typeof process !== "undefined" && process.env["APP_BASE_URL"]) || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}${path}`;
}

class ClientQueryBuilder<Row extends Record<string, any> = Record<string, any>, Result = Row[]>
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
  ): ClientQueryBuilder<Row, NewResult> {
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
    return this as unknown as ClientQueryBuilder<Row, NewResult>;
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

  single(): ClientQueryBuilder<Row, Row> {
    this.isSingle = true;
    this.limitVal = 1;
    return this as unknown as ClientQueryBuilder<Row, Row>;
  }

  maybeSingle(): ClientQueryBuilder<Row, Row | null> {
    this.isMaybeSingle = true;
    this.limitVal = 1;
    return this as unknown as ClientQueryBuilder<Row, Row | null>;
  }

  insert(data: Record<string, any> | Record<string, any>[]): ClientQueryBuilder<Row, null> {
    this.action = "insert";
    this.payload = data;
    return this as unknown as ClientQueryBuilder<Row, null>;
  }

  update(data: Record<string, any>): ClientQueryBuilder<Row, null> {
    this.action = "update";
    this.payload = data;
    return this as unknown as ClientQueryBuilder<Row, null>;
  }

  upsert(data: Record<string, any> | Record<string, any>[]): ClientQueryBuilder<Row, null> {
    this.action = "upsert";
    this.payload = data;
    return this as unknown as ClientQueryBuilder<Row, null>;
  }

  delete(): ClientQueryBuilder<Row, null> {
    this.action = "delete";
    return this as unknown as ClientQueryBuilder<Row, null>;
  }

  private async execute(): Promise<QueryResult<Result>> {
    const desc: QueryDescriptor = {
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

    try {
      const res = await fetch(resolveApiUrl("/api/db"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(desc),
      });
      const json = (await res.json().catch(() => null)) as QueryResult<Result> | null;
      if (!res.ok || !json) {
        return {
          data: null as Result,
          error: { message: json?.error?.message || `Database request failed (${res.status})` },
          count: null,
        };
      }
      return json;
    } catch (err) {
      return {
        data: null as Result,
        error: { message: err instanceof Error ? err.message : "Database request failed" },
        count: null,
      };
    }
  }

  then<TResult1 = QueryResult<Result>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<Result>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export interface AuthUser {
  id: string;
  email: string;
  role?: string;
  org_id?: string | null;
  full_name?: string | null;
  user_metadata?: Record<string, any>;
}

export const supabase = {
  from<T extends TableName | (string & {})>(table: T) {
    return new ClientQueryBuilder<TableRow<T>>(table);
  },

  auth: {
    async getUser(): Promise<{ data: { user: AuthUser | null }; error: Error | null }> {
      try {
        const res = await fetch(resolveApiUrl("/api/auth/me"), {
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        });
        if (res.ok) {
          const data = (await res.json()) as { user?: AuthUser | null };
          return { data: { user: data.user ?? null }, error: null };
        }
        return { data: { user: null }, error: null };
      } catch {
        return { data: { user: null }, error: null };
      }
    },

    async signInWithPassword(credentials: { email: string; password: string }) {
      try {
        const res = await fetch(resolveApiUrl("/api/auth/login"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: credentials.email, password: credentials.password }),
        });
        const data = (await res.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
        if (res.ok) return { data, error: null };
        return { data: null, error: new Error(data.error || "Login failed") };
      } catch (e) {
        return { data: null, error: e instanceof Error ? e : new Error("Login failed") };
      }
    },

    async signInWithOAuth(_options: unknown) {
      return {
        data: null as { url?: string } | null,
        error: new Error("Google OAuth is not enabled on self-hosted VPS; use email & password."),
      };
    },

    async signOut(_opts?: unknown) {
      try {
        await fetch(resolveApiUrl("/api/auth/logout"), {
          method: "POST",
          credentials: "include",
        });
      } catch {
        // Ignore network errors during signout
      }
      return { error: null as Error | null };
    },

    onAuthStateChange(
      _callback: (event: string, session: { user?: AuthUser | null } | null) => void,
    ) {
      return { data: { subscription: { unsubscribe: () => {} } } };
    },

    async exchangeCodeForSession(code: string) {
      try {
        const res = await fetch(resolveApiUrl("/api/auth/callback"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as { user?: AuthUser | null };
          return { data: { user: data.user ?? null }, error: null };
        }
        return { data: { user: null as AuthUser | null }, error: new Error("Recovery link is invalid or has expired.") };
      } catch (e) {
        return { data: { user: null as AuthUser | null }, error: e instanceof Error ? e : new Error("Callback failed") };
      }
    },

    async updateUser(attrs: { password?: string }) {
      if (!attrs.password) return { error: null as Error | null };
      try {
        const res = await fetch(resolveApiUrl("/api/auth/update-password"), {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: attrs.password }),
        });
        if (res.ok) return { error: null };
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        return { error: new Error(data.error || "Failed updating password.") };
      } catch (e) {
        return { error: e instanceof Error ? e : new Error("Failed updating password.") };
      }
    },
  },

  storage: {
    from(bucket: string) {
      return {
        async createSignedUrl(filePath: string, _expiresIn?: number) {
          const clean = filePath.replace(/^\/+/, "");
          return {
            data: {
              signedUrl: resolveApiUrl(
                `/api/storage/file?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(clean)}`,
              ),
            },
            error: null as Error | null,
          };
        },
        getPublicUrl(filePath: string) {
          const clean = filePath.replace(/^\/+/, "");
          return {
            data: {
              publicUrl: resolveApiUrl(
                `/api/storage/file?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(clean)}`,
              ),
            },
          };
        },
        async upload(filePath: string, file: Blob | File, _opts?: unknown) {
          try {
            const form = new FormData();
            form.append("bucket", bucket);
            form.append("path", filePath.replace(/^\/+/, ""));
            form.append("file", file);
            const res = await fetch(resolveApiUrl("/api/storage/upload"), {
              method: "POST",
              credentials: "include",
              body: form,
            });
            const data = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
            if (!res.ok || !data.path) {
              return { data: { path: "" }, error: new Error(data.error || "Upload failed") };
            }
            return { data: { path: data.path }, error: null };
          } catch (e) {
            return {
              data: { path: "" },
              error: e instanceof Error ? e : new Error("Upload failed"),
            };
          }
        },
        async remove(_paths: string[]) {
          return { error: null as Error | null };
        },
      };
    },
  },

  channel(_name: string) {
    const ch = {
      on: (_event: string, _filter: unknown, _callback: unknown) => ch,
      subscribe: (callback?: (status: string) => void) => {
        callback?.("SUBSCRIBED");
        return ch;
      },
    };
    return ch;
  },

  removeChannel(_channel: unknown) {},
};

export { supabase as default };
