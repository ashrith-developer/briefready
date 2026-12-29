import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { SAMPLES } from "./samples";

describe.each(SAMPLES)("$name", (s) => {
  const r = analyze(s.request, null);
  const has = (status: string, q: string) => r.points.some((p) => p.status === status && p.quote.includes(q));

  it("quotes every point word for word", () => {
    for (const p of r.points) expect(s.request.slice(p.start, p.end)).toBe(p.quote);
  });
  it("finds what the client settled", () => { expect(s.confirmed.filter((q) => !has("confirmed", q))).toEqual([]); });
  it("marks vague or optional wording as Unclear", () => { expect(s.unclear.filter((q) => !has("unclear", q))).toEqual([]); });
  it("never confirms doubtful wording", () => { expect(s.neverConfirmed.filter((q) => has("confirmed", q))).toEqual([]); });
  it("lists the decisions that are missing", () => {
    const found = new Set(r.missing.map((m) => m.topic));
    expect(s.missing.filter((t) => !found.has(t))).toEqual([]);
  });
});

it("does not take the date for sending photos as the project deadline", () => {
  const r = analyze(SAMPLES[2].request, null);
  expect(r.points.filter((p) => p.topic === "deadline").map((p) => p.quote)).toEqual(["The site must be live by 20 January 2027"]);
});
