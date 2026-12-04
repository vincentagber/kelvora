import { createFileRoute } from "@tanstack/react-router";
import { getRequestSessionUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { hashPassword } from "@/lib/password.server";

export const Route = createFileRoute("/api/auth/update-password")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const session = await getRequestSessionUser(request);
        if (!session) {
          return Response.json({ error: "Unauthorized. Please use a valid reset link or sign in." }, { status: 401 });
        }

        const body = (await request.json().catch(() => ({}))) as { password?: string };
        const password = body.password ?? "";
        if (password.length < 8) {
          return Response.json(
            { error: "Password must be at least 8 characters." },
            { status: 400 },
          );
        }

        const hashed = hashPassword(password);
        await query("UPDATE users SET password_hash = ? WHERE id = ?", [hashed, session.id]);
        return Response.json({ ok: true }, { status: 200 });
      },
    },
  },
});
