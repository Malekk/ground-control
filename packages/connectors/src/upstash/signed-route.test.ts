import { createHash, createHmac } from "node:crypto";
import { Receiver } from "@upstash/qstash";
import { describe, expect, it, vi } from "vitest";
import { createSignedRoute } from "./signed-route.js";

const CURRENT_KEY = "sig_current_test_key";
const NEXT_KEY = "sig_next_test_key";
const APP_URL = "https://gc.example.app";

const base64url = (input: Buffer | string) => Buffer.from(input).toString("base64url");

/** Signe comme QStash : JWT HS256, `sub` = URL publiée, `body` = SHA-256 du corps. */
const sign = (
  key: string,
  url: string,
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000),
) => {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      iss: "Upstash",
      sub: url,
      iat: nowSeconds,
      nbf: nowSeconds,
      exp: nowSeconds + 300,
      jti: "jwt_test",
      body: base64url(createHash("sha256").update(body).digest()),
    }),
  );
  const signature = base64url(createHmac("sha256", key).update(`${header}.${payload}`).digest());
  return `${header}.${payload}.${signature}`;
};

const setup = () => {
  const handle = vi.fn(async (body: unknown) => Response.json({ received: body }));
  const route = createSignedRoute({
    verifier: new Receiver({
      currentSigningKey: CURRENT_KEY,
      nextSigningKey: NEXT_KEY,
      devMode: false,
    }),
    appUrl: APP_URL,
    handle,
  });
  return { route, handle };
};

const request = (body: string, signature?: string, path = "/api/cron/daily") =>
  new Request(`http://0.0.0.0:3000${path}`, {
    method: "POST",
    body,
    headers: signature ? { "Upstash-Signature": signature } : {},
  });

describe("createSignedRoute", () => {
  it("accepts a valid signature and hands the parsed body over", async () => {
    const { route, handle } = setup();
    const body = JSON.stringify({ task: "daily" });
    const response = await route(
      request(body, sign(CURRENT_KEY, `${APP_URL}/api/cron/daily`, body)),
    );
    expect(response.status).toBe(200);
    expect(handle).toHaveBeenCalledWith({ task: "daily" });
  });

  it("accepts a signature made with the next signing key (rotation)", async () => {
    const { route } = setup();
    const response = await route(request("{}", sign(NEXT_KEY, `${APP_URL}/api/cron/daily`, "{}")));
    expect(response.status).toBe(200);
  });

  it.each([
    ["no signature", undefined, "missing_signature"],
    ["a wrong key", sign("attacker", `${APP_URL}/api/cron/daily`, "{}"), "invalid_signature"],
    [
      "another endpoint",
      sign(CURRENT_KEY, `${APP_URL}/api/qstash/other`, "{}"),
      "invalid_signature",
    ],
    [
      "a tampered body",
      sign(CURRENT_KEY, `${APP_URL}/api/cron/daily`, '{"a":1}'),
      "invalid_signature",
    ],
    [
      "an expired token",
      sign(CURRENT_KEY, `${APP_URL}/api/cron/daily`, "{}", 1_000_000),
      "invalid_signature",
    ],
  ])("rejects %s with 401 and runs nothing", async (_label, signature, code) => {
    const { route, handle } = setup();
    const response = await route(request("{}", signature));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: code });
    expect(handle).not.toHaveBeenCalled();
  });

  it("rejects a signed but malformed JSON body with 400", async () => {
    const { route, handle } = setup();
    const response = await route(
      request("{oops", sign(CURRENT_KEY, `${APP_URL}/api/cron/daily`, "{oops")),
    );
    expect(response.status).toBe(400);
    expect(handle).not.toHaveBeenCalled();
  });
});
