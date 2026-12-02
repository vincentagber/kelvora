// cPanel VPS: JWT-based auth attacher replacing Supabase auth-attacher.
// Attaches the session JWT as a Bearer header to server function RPCs.

import { createMiddleware } from "@tanstack/react-start";

export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    // Read JWT from cookie (set by /api/auth/login)
    let token: string | undefined;
    if (typeof document !== "undefined") {
      const match = document.cookie.match(/(?:^|;\s*)kelvonix_session=([^;]+)/);
      if (match) token = match[1];
    }
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
);

export { attachSupabaseAuth as default };
