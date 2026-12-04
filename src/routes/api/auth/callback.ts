import { createFileRoute } from "@tanstack/react-router";
import { buildSessionCookieHeader, createSession, verifySession } from "@/lib/auth";

export const Route = createFileRoute("/api/auth/callback")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const body = (await request.json().catch(() => ({}))) as { code?: string };
        const code = body.code?.trim();
        if (!code) {
          return Response.json({ error: "Missing recovery token." }, { status: 400 });
        }

        const session = await verifySession(code);
        if (!session) {
          return Response.json({ error: "Recovery link is invalid or has expired." }, { status: 401 });
        }

        const freshToken = await createSession(session);
        return new Response(JSON.stringify({ ok: true, user: session }), {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": buildSessionCookieHeader(freshToken, request),
          },
        });
      },
    },
  },
});
