import { createFileRoute } from "@tanstack/react-router";
import { getRequestSessionUser } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { executeDbQuery } from "@/lib/mysql-query.server";
import type { QueryDescriptor } from "@/lib/query-types";

const BLOCKED_CLIENT_TABLES = new Set([
  "users",
  "platform_admins",
  "secure_action_tokens",
  "processed_webhook_events",
]);

const ORG_SCOPED_TABLES = new Set([
  "profiles",
  "user_roles",
  "org_invitations",
  "projects",
  "sites",
  "units_of_measure",
  "item_categories",
  "suppliers",
  "items",
  "cost_codes",
  "approval_rules",
  "requisitions",
  "approval_steps",
  "approval_audit_log",
  "rfqs",
  "rfq_invitations",
  "quotes",
  "purchase_orders",
  "delivery_receipts",
  "invoices",
  "payments",
  "billing_invoices",
  "approval_delegations",
  "tenant_subscriptions",
]);

const ALLOWED_CLIENT_TABLES = new Set([
  ...ORG_SCOPED_TABLES,
  "organizations",
  "notifications",
  "requisition_items",
  "quote_items",
  "po_line_items",
  "delivery_receipt_items",
  "invoice_items",
]);

export const Route = createFileRoute("/api/db")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const session = await getRequestSessionUser(request);
        if (!session) {
          return Response.json(
            { data: null, error: { message: "Unauthorized" }, count: null },
            { status: 401 },
          );
        }

        const desc = (await request.json().catch(() => null)) as QueryDescriptor | null;
        if (!desc || !desc.table || BLOCKED_CLIENT_TABLES.has(desc.table) || !ALLOWED_CLIENT_TABLES.has(desc.table)) {
          return Response.json(
            { data: null, error: { message: "Forbidden table access" }, count: null },
            { status: 403 },
          );
        }

        const pool = getPool();
        const [profileRows] = await pool.query(
          "SELECT `org_id` FROM `profiles` WHERE `id` = ? LIMIT 1",
          [session.id],
        );
        const orgId = (profileRows as Array<{ org_id: string | null }>)[0]?.org_id ?? session.org_id ?? null;

        const scoped: QueryDescriptor = {
          ...desc,
          filters: [...(desc.filters || [])],
        };

        if (desc.table === "notifications") {
          scoped.filters = scoped.filters.filter((f) => f.column !== "user_id");
          scoped.filters.push({ column: "user_id", operator: "eq", value: session.id });
        } else if (desc.table === "organizations") {
          if (!orgId) {
            return Response.json({ data: desc.isSingle || desc.isMaybeSingle ? null : [], error: null, count: 0 });
          }
          scoped.filters = scoped.filters.filter((f) => f.column !== "id");
          scoped.filters.push({ column: "id", operator: "eq", value: orgId });
        } else if (desc.table === "profiles" && !orgId) {
          scoped.filters = scoped.filters.filter((f) => f.column !== "id");
          scoped.filters.push({ column: "id", operator: "eq", value: session.id });
        } else if (ORG_SCOPED_TABLES.has(desc.table)) {
          if (!orgId) {
            return Response.json({
              data: desc.isSingle || desc.isMaybeSingle ? null : [],
              error: null,
              count: 0,
            });
          }
          scoped.filters = scoped.filters.filter((f) => f.column !== "org_id");
          scoped.filters.push({ column: "org_id", operator: "eq", value: orgId });

          if ((desc.action === "insert" || desc.action === "upsert") && desc.payload) {
            if (Array.isArray(desc.payload)) {
              scoped.payload = desc.payload.map((row) => ({
                ...(row as Record<string, unknown>),
                org_id: orgId,
              }));
            } else {
              scoped.payload = {
                ...(desc.payload as Record<string, unknown>),
                org_id: orgId,
              };
            }
          }
        }

        const result = await executeDbQuery(scoped);
        return Response.json(result, { status: result.error ? 400 : 200 });
      },
    },
  },
});
