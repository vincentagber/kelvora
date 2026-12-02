import { createFileRoute } from "@tanstack/react-start";
import { createSession } from "@/lib/auth";

export const Route = createFileRoute("/api/auth/login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { email, password } = (await request.json()) as { email: string; password: string };

        // Look up user in MySQL users table
        const { query } = await import("@/lib/db");
        const [rows] = await query("SELECT id, email, password_hash, role FROM users WHERE email = ?", [
          email,
        ]);
        const users = rows as any[];

        if (users.length === 0 || users[0].password_hash !== password) {
          return new Response(
            JSON.stringify({ error: "Invalid email or password" }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          );
        }

        const user = users[0];
        const token = await createSession({
          id: user.id,
          email: user.email,
          role: user.role,
        });

        return new Response(
          JSON.stringify({ user: { id: user.id, email: user.email, role: user.role } }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Set-Cookie": `kelvonix_session=${token}; HttpOnly; Path=/; Max-Age=604800; SameSite=Lax`,
            },
          },
        );
      },
    },
  },
});
