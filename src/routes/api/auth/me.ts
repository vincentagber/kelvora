import { createFileRoute } from "@tanstack/react-start";
import { verifySession } from "@/lib/auth";

export const Route = createFileRoute("/api/auth/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const cookieHeader = request.headers.get("cookie");
        if (!cookieHeader) {
          return new Response(JSON.stringify({ user: null }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        const match = cookieHeader.match(/(?:^|;\s*)kelvonix_session=([^;]+)/);
        if (!match) {
          return new Response(JSON.stringify({ user: null }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        const session = await verifySession(match[1]);
        if (!session) {
          return new Response(JSON.stringify({ user: null }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        return new Response(
          JSON.stringify({ user: { id: session.id, email: session.email, role: session.role } }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      },
    },
  },
});
