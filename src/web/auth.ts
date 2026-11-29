import { randomBytes, timingSafeEqual } from "crypto";
import type { IncomingMessage } from "http";
import type { Request, Response, NextFunction } from "express";

/** Values that must never work as a real token. */
const PLACEHOLDERS = new Set(["", "changeme"]);

export interface ResolvedToken {
  token: string;
  /** True when no usable WEB_AUTH_TOKEN was set and a random one was made. */
  generated: boolean;
}

/**
 * Uses WEB_AUTH_TOKEN when it is set to something real. Otherwise makes a
 * random token for this run, so the dashboard is never open with a
 * well-known password.
 */
export function resolveWebToken(fromEnv: string | undefined): ResolvedToken {
  const value = (fromEnv ?? "").trim();
  if (!PLACEHOLDERS.has(value)) return { token: value, generated: false };
  return { token: randomBytes(24).toString("base64url"), generated: true };
}

/** Constant-time token check. */
export function tokenMatches(candidate: string | null | undefined, token: string): boolean {
  if (!candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(token);
  if (a.length !== b.length) {
    timingSafeEqual(b, b);
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Express middleware: requires `Authorization: Bearer <token>`. */
export function bearerAuth(token: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const header = req.headers["authorization"] ?? "";
    const candidate = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!tokenMatches(candidate, token)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    next();
  };
}

/** WebSocket handshake check: the client passes the token as `/ws?token=...`. */
export function wsRequestAuthorized(req: IncomingMessage, token: string): boolean {
  const url = new URL(req.url ?? "/", "http://localhost");
  return tokenMatches(url.searchParams.get("token"), token);
}
