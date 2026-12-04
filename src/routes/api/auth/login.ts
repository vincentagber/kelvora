import { createFileRoute } from "@tanstack/react-router";
import { buildSessionCookieHeader, createSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { verifyPassword } from "@/lib/password.server";

export const Route = createFileRoute("/api/auth/login")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          email?: string;
          password?: string;
        };
        const email = (body.email ?? "").trim().toLowerCase();
        const password = body.password ?? "";

        if (!email || !password) {
          return Response.json({ error: "Email and password are required." }, { status: 400 });
        }

        const [rows] = await query(
          "SELECT id, email, password_hash, role FROM users WHERE LOWER(email) = ? LIMIT 1",
          [email],
        );
        const users = rows as Array<{
          id: string;
          email: string;
          password_hash: string;
          role: string;
        }>;

        const user = users[0];
        if (!user || !verifyPassword(password, user.password_hash)) {
          return Response.json({ error: "Invalid email or password" }, { status: 401 });
        }

        const [profileRows] = await query(
          "SELECT org_id, full_name FROM profiles WHERE id = ? LIMIT 1",
          [user.id],
        );
        const profile = (profileRows as Array<{ org_id: string | null; full_name: string | null }>)[0];

        const token = await createSession({
          id: user.id,
          email: user.email,
          role: user.role,
          org_id: profile?.org_id ?? null,
          full_name: profile?.full_name ?? null,
        });

        return new Response(
          JSON.stringify({
            user: {
              id: user.id,
              email: user.email,
              role: user.role,
              org_id: profile?.org_id ?? null,
              full_name: profile?.full_name ?? null,
            },
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Set-Cookie": buildSessionCookieHeader(token, request),
            },
          },
        );
      },
    },
  },
});
