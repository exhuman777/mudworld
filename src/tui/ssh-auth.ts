import { utils } from "ssh2";
import type { AuthContext, ParsedKey } from "ssh2";
import { timingSafeEqual } from "crypto";
import * as fs from "fs";

export interface SshAuthOptions {
  /** Public keys allowed to log in (from an authorized_keys file). */
  keys: ParsedKey[];
  /** Optional shared password. Empty or undefined disables password login. */
  password?: string;
}

/** Constant-time comparison that also hides length differences. */
function sameBytes(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

/**
 * Reads an OpenSSH authorized_keys file. Blank lines, comments and lines
 * that do not parse as a public key are skipped. A missing file gives [].
 */
export function loadAuthorizedKeys(filePath: string): ParsedKey[] {
  if (!filePath || !fs.existsSync(filePath)) return [];
  const keys: ParsedKey[] = [];
  for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parsed = utils.parseKey(line);
    if (parsed instanceof Error) {
      console.warn(`[ssh] Skipping unreadable line in ${filePath}`);
      continue;
    }
    keys.push(Array.isArray(parsed) ? parsed[0] : parsed);
  }
  return keys;
}

/** True when at least one login method is configured. */
export function authConfigured(opts: SshAuthOptions): boolean {
  return opts.keys.length > 0 || Boolean(opts.password);
}

/**
 * Builds the ssh2 "authentication" handler.
 * - publickey: key must be in the allow list; the signature is verified.
 * - password: only when a password is configured; constant-time compare.
 * - everything else is rejected, and the client is told which methods work.
 */
export function createAuthHandler(opts: SshAuthOptions): (ctx: AuthContext) => void {
  const methods: Array<"publickey" | "password"> = [];
  if (opts.keys.length > 0) methods.push("publickey");
  if (opts.password) methods.push("password");
  const expectedPassword = opts.password ? Buffer.from(opts.password) : null;

  return (ctx: AuthContext) => {
    if (ctx.method === "publickey" && opts.keys.length > 0) {
      const match = opts.keys.find(
        (k) => k.type === ctx.key.algo && sameBytes(ctx.key.data, k.getPublicSSH())
      );
      if (!match) return ctx.reject(methods);
      // Without a signature the client only asks "would this key work?".
      if (ctx.signature && match.verify(ctx.blob!, ctx.signature, ctx.hashAlgo) !== true) {
        return ctx.reject(methods);
      }
      return ctx.accept();
    }

    if (ctx.method === "password" && expectedPassword) {
      return sameBytes(Buffer.from(ctx.password), expectedPassword)
        ? ctx.accept()
        : ctx.reject(methods);
    }

    return ctx.reject(methods);
  };
}
