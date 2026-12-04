export type FilterOperator =
  | "eq"
  | "neq"
  | "ilike"
  | "like"
  | "in"
  | "is"
  | "gte"
  | "lte"
  | "gt"
  | "lt";

export interface QueryFilter {
  column: string;
  operator: FilterOperator;
  value: unknown;
}

export interface QueryOrder {
  column: string;
  ascending: boolean;
}

export type QueryAction = "select" | "count" | "insert" | "update" | "upsert" | "delete";

export interface QueryDescriptor {
  table: string;
  action: QueryAction;
  selectCols: string;
  returnSelect: string | null;
  filters: QueryFilter[];
  orderBy: QueryOrder | null;
  limitVal: number | null;
  offsetVal: number | null;
  isCount: boolean;
  isHead: boolean;
  isSingle: boolean;
  isMaybeSingle: boolean;
  payload: unknown;
}

export interface QueryResult<T = any> {
  data: T;
  error: { message: string; code?: string; status?: number } | null;
  count: number | null;
}
