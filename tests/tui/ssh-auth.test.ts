import { afterEach, describe, expect, it } from "vitest";
import { Client, Server, utils } from "ssh2";
import type { AddressInfo } from "net";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { authConfigured, createAuthHandler, loadAuthorizedKeys, type SshAuthOptions } from "../../src/tui/ssh-auth.js";

const hostKey = utils.generateKeyPairSync("ed25519").private;
const good = utils.generateKeyPairSync("ed25519");
const bad = utils.generateKeyPairSync("ed25519");

function keysFile(...lines: string[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mudworld-ssh-"));
  const file = path.join(dir, "authorized_keys");
  fs.writeFileSync(file, lines.join("\n"));
  return file;
}

let servers: Server[] = [];
afterEach(() => {
  for (const s of servers) s.close();
  servers = [];
});

/** Starts a real ssh2 server with the auth handler, returns its port. */
function serve(opts: SshAuthOptions): Promise<number> {
  const server = new Server({ hostKeys: [hostKey] }, (client) => {
    client.on("authentication", createAuthHandler(opts));
    client.on("ready", () => client.end());
    client.on("error", () => {});
  });
  servers.push(server);
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port)));
}

/** Resolves "ok" when login succeeds, "refused" when the server says no. */
function login(port: number, creds: { privateKey?: string; password?: string }): Promise<"ok" | "refused"> {
  return new Promise((resolve) => {
    const c = new Client();
    c.on("ready", () => {
      c.end();
      resolve("ok");
    });
    c.on("error", () => resolve("refused"));
    c.connect({ host: "127.0.0.1", port, username: "king", tryKeyboard: false, ...creds });
  });
}

describe("loadAuthorizedKeys", () => {
  it("reads keys, skips comments, blanks and garbage", () => {
    const file = keysFile("# my laptop", "", good.public, "not a key at all");
    expect(loadAuthorizedKeys(file)).toHaveLength(1);
  });
  it("missing file gives no keys", () => {
    expect(loadAuthorizedKeys("/nope/authorized_keys")).toEqual([]);
  });
});

describe("authConfigured", () => {
  it("is false with no keys and no password", () => {
    expect(authConfigured({ keys: [], password: "" })).toBe(false);
  });
});

describe("SSH login", () => {
  it("lets in a listed key", async () => {
    const port = await serve({ keys: loadAuthorizedKeys(keysFile(good.public)) });
    expect(await login(port, { privateKey: good.private })).toBe("ok");
  });

  it("refuses a key that is not listed", async () => {
    const port = await serve({ keys: loadAuthorizedKeys(keysFile(good.public)) });
    expect(await login(port, { privateKey: bad.private })).toBe("refused");
  });

  it("refuses a password when only keys are configured", async () => {
    const port = await serve({ keys: loadAuthorizedKeys(keysFile(good.public)) });
    expect(await login(port, { password: "anything" })).toBe("refused");
  });

  it("checks the password when one is set", async () => {
    const port = await serve({ keys: [], password: "s3cret" });
    expect(await login(port, { password: "s3cret" })).toBe("ok");
    expect(await login(port, { password: "wrong" })).toBe("refused");
  });

  it("refuses everyone when nothing is configured", async () => {
    const port = await serve({ keys: [], password: "" });
    expect(await login(port, { privateKey: good.private })).toBe("refused");
    expect(await login(port, { password: "" })).toBe("refused");
  });
});
