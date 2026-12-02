import { createFileRoute } from "@tanstack/react-start";

export const Route = createFileRoute("/api/auth/logout")({
  server: {
    handlers: {
      POST: async () => {
        return new Response(
          JSON.stringify({ ok: true }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Set-Cookie": `kelvonix_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`,
            },
          },
        );
      },
    },
  },
});
