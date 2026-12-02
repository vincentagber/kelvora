import { createFileRoute } from "@tanstack/react-start";

export const Route = createFileRoute("/api/auth/callback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // OAuth callback placeholder - not used for cPanel deployment
        return new Response(
          JSON.stringify({ ok: true }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
