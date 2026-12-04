// VPS: JWT-based auth middleware verifying the kelvonix_session cookie or Bearer token.

import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { getRequestSessionUser } from "@/lib/auth";

export const requireSupabaseAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const request = getRequest();
    if (!request?.headers) {
      throw new Error("Unauthorized: No request headers available");
    }

    const session = await getRequestSessionUser(request);
    if (!session) {
      throw new Error("Unauthorized: Please sign in to continue.");
    }

    return next({
      context: {
        userId: session.id,
        claims: {
          sub: session.id,
          email: session.email,
          org_id: session.org_id ?? undefined,
          role: session.role ?? undefined,
        },
      },
    });
  },
);

export { requireSupabaseAuth as default };
