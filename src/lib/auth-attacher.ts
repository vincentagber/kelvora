// Browser same-origin RPC requests automatically carry the HttpOnly kelvonix_session cookie.
// This middleware remains registered on startInstance to keep the function middleware pipeline intact.

import { createMiddleware } from "@tanstack/react-start";

export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    return next({ headers: {} });
  },
);

export { attachSupabaseAuth as default };
