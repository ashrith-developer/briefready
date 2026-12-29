import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { suggest } from "../lib/ai";

/** Google's reply is simulated here, so these tests need no key and no network. */
const reply = (points: unknown) => new Response(JSON.stringify({
  candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify({ points }) }] }, finishReason: "STOP" }],
  usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
}), { status: 200, headers: { "content-type": "application/json" } });
const point = { topic: "deliverables", text: "5 pages", quote: "5 pages" };
const calls: { url: string; body: string }[] = [];
let replies: (() => Response)[] = [];

beforeEach(() => {
  calls.length = 0;
  vi.stubEnv("GEMINI_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async (url: unknown, init: RequestInit) => { calls.push({ url: String(url), body: String(init.body) }); return replies.shift()!(); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("reads the suggested points", async () => {
  replies = [() => reply([point])];
  expect(await suggest("We need 5 pages")).toEqual([point]);
  expect(calls[0].body).toContain("We need 5 pages");
});
it("moves to the second model when the first is over its limit", async () => {
  replies = [() => new Response(JSON.stringify({ error: { code: 429, message: "quota", status: "RESOURCE_EXHAUSTED" } }), { status: 429 }), () => reply([point])];
  expect(await suggest("We need 5 pages")).toEqual([point]);
  expect(calls[0].url).not.toBe(calls[1].url);
});
it("fails cleanly when the data has the wrong shape", async () => {
  replies = [() => reply([{ topic: "nonsense" }]), () => reply("no")];
  await expect(suggest("We need 5 pages")).rejects.toThrow();
});
it("never logs the client's message", async () => {
  replies = [() => reply("no"), () => reply("no")];
  await suggest("Secret bakery plan").catch(() => {});
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("Secret");
});
