import { SignJWT, jwtVerify } from "jose";

const SECRET = new TextEncoder().encode(process.env["SESSION_SECRET"] || "kelvonix-change-me-in-production");
const COOKIE_NAME = "kelvonix_session";

export interface SessionUser {
  id: string;
  email: string;
  full_name?: string;
  role?: string;
  org_id?: string;
}

export async function createSession(user: SessionUser): Promise<string> {
  return await new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(SECRET);
}

export async function verifySession(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return payload as unknown as SessionUser;
  } catch {
    return null;
  }
}

export function getSessionCookieName(): string {
  return COOKIE_NAME;
}
