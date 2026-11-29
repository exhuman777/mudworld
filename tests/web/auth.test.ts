import { afterEach, describe, expect, it } from "vitest";
import * as http from "http";
import type { AddressInfo } from "net";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";
import { bearerAuth, resolveWebToken, tokenMatches, wsRequestAuthorized } from "../../src/web/auth.js";

describe("resolveWebToken", () => {
  it("keeps a real token", () => {
    expect(resolveWebToken("my-own-token")).toEqual({ token: "my-own-token", generated: false });
  });
  it.each([undefined, "", "  ", "changeme"])("replaces %j with a random token", (v) => {
    const r = resolveWebToken(v);
    expect(r.generated).toBe(true);
    expect(r.token.length).toBeGreaterThanOrEqual(32);
    expect(r.token).not.toBe("changeme");
  });
  it("gives a different token each run", () => {
    expect(resolveWebToken("").token).not.toBe(resolveWebToken("").token);
  });
});

describe("tokenMatches", () => {
  it("matches only the exact token", () => {
    expect(tokenMatches("abc", "abc")).toBe(true);
    expect(tokenMatches("abd", "abc")).toBe(false);
    expect(tokenMatches("ab", "abc")).toBe(false);
    expect(tokenMatches(null, "abc")).toBe(false);
  });
});

const TOKEN = "test-token-123";
let server: http.Server | null = null;
afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())));

/** Real HTTP + WebSocket server with the same wiring as src/web/server.ts. */
function serve(): Promise<number> {
  const app = express();
  app.use("/api", bearerAuth(TOKEN));
  app.get("/api/ping", (_req, res) => { res.json({ ok: true }); });
  server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws", verifyClient: (info: { req: http.IncomingMessage }) => wsRequestAuthorized(info.req, TOKEN) });
  wss.on("connection", (ws) => ws.send("hello"));
  return new Promise((r) => server!.listen(0, "127.0.0.1", () => r((server!.address() as AddressInfo).port)));
}

function wsOpen(port: number, query: string): Promise<"open" | "refused"> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${query}`);
    ws.on("message", () => { ws.close(); resolve("open"); });
    ws.on("error", () => resolve("refused"));
  });
}

describe("web server auth", () => {
  it("API: 401 without token, 401 with old default, 200 with token", async () => {
    const port = await serve();
    const get = (h?: string) => fetch(`http://127.0.0.1:${port}/api/ping`, { headers: h ? { Authorization: h } : {} }).then((r) => r.status);
    expect(await get()).toBe(401);
    expect(await get("Bearer changeme")).toBe(401);
    expect(await get(`Bearer ${TOKEN}`)).toBe(200);
  });

  it("WebSocket: refused without token or with a wrong one, open with token", async () => {
    const port = await serve();
    expect(await wsOpen(port, "")).toBe("refused");
    expect(await wsOpen(port, "?token=changeme")).toBe("refused");
    expect(await wsOpen(port, `?token=${TOKEN}`)).toBe("open");
  });
});
