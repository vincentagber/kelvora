// cPanel VPS: JWT-based auth middleware replacing Supabase auth-middleware.
// Protects TanStack Start server functions by verifying the session JWT.

import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { jwtVerify } from "jose";

const SECRET = new TextEncoder().encode(process.env["SESSION_SECRET"] || "kelvonix-change-me-in-production");

interface SessionClaims {
  sub: string;
  email: string;
  org_id?: string;
  role?: string;
  [key: string]: any;
}

export const requireSupabaseAuth = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const request = getRequest();
    if (!request?.headers) {
      throw new Error("Unauthorized: No request headers available");
    }

    const authHeader = request.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      throw new Error("Unauthorized: No authorization header provided");
    }

    const token = authHeader.slice(7);
    if (!token) {
      throw new Error("Unauthorized: No token provided");
    }

    try {
      const { payload } = await jwtVerify(token, SECRET);
      const claims = payload as unknown as SessionClaims;

      return next({
        context: {
          userId: claims.sub,
          claims,
        },
      });
    } catch {
      throw new Error("Unauthorized: Invalid token");
    }
  },
);

export { requireSupabaseAuth as default };
