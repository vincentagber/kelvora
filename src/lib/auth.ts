import { SignJWT, jwtVerify } from "jose";

const SECRET = new TextEncoder().encode(
  process.env["SESSION_SECRET"] || "kelvonix-change-me-in-production",
);
const COOKIE_NAME = "kelvonix_session";

export interface SessionUser {
  id: string;
  sub?: string;
  email: string;
  full_name?: string | null;
  role?: string;
  org_id?: string | null;
}

export async function createSession(user: SessionUser): Promise<string> {
  return await new SignJWT({
    id: user.id,
    sub: user.id,
    email: user.email,
    full_name: user.full_name ?? null,
    role: user.role ?? "user",
    org_id: user.org_id ?? null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(SECRET);
}

export async function verifySession(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    const raw = payload as Record<string, unknown>;
    const id = String(raw["id"] || raw["sub"] || "");
    const email = String(raw["email"] || "");
    if (!id || !email) return null;
    return {
      id,
      sub: id,
      email,
      full_name: typeof raw["full_name"] === "string" ? raw["full_name"] : null,
      role: typeof raw["role"] === "string" ? raw["role"] : "user",
      org_id: typeof raw["org_id"] === "string" ? raw["org_id"] : null,
    };
  } catch {
    return null;
  }
}

export function parseSessionCookie(cookieHeader: string | null | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const match = cookieHeader.match(/(?:^|;\s*)kelvonix_session=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

export async function getRequestSessionUser(request: Request | undefined): Promise<SessionUser | null> {
  if (!request?.headers) return null;
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return verifySession(token);
  }
  const cookieToken = parseSessionCookie(request.headers.get("cookie"));
  if (cookieToken) return verifySession(cookieToken);
  return null;
}

export function getSessionCookieName(): string {
  return COOKIE_NAME;
}

export function buildSessionCookieHeader(token: string, request?: Request): string {
  const isHttps =
    (process.env["APP_BASE_URL"] || "").startsWith("https://") ||
    (request?.url || "").startsWith("https://") ||
    request?.headers.get("x-forwarded-proto") === "https";
  const secure = isHttps ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=604800; SameSite=Lax${secure}`;
}

export function clearSessionCookieHeader(request?: Request): string {
  const isHttps =
    (process.env["APP_BASE_URL"] || "").startsWith("https://") ||
    (request?.url || "").startsWith("https://") ||
    request?.headers.get("x-forwarded-proto") === "https";
  const secure = isHttps ? "; Secure" : "";
  return `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}
