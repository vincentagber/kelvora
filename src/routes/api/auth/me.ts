import { createFileRoute } from "@tanstack/react-router";
import { getRequestSessionUser } from "@/lib/auth";

export const Route = createFileRoute("/api/auth/me")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const session = await getRequestSessionUser(request);
        if (!session) {
          return Response.json({ user: null }, { status: 200 });
        }

        return Response.json(
          {
            user: {
              id: session.id,
              email: session.email,
              role: session.role,
              org_id: session.org_id ?? null,
              full_name: session.full_name ?? null,
            },
          },
          { status: 200 },
        );
      },
    },
  },
});
