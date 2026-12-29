import { describe, expect, it } from "vitest";
import { analyze, unsorted } from "../lib/analyze";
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

/** Found by trying new messages after the first version. Each one failed before it was fixed. */
describe("problems found while testing", () => {
  const quotes = (request: string, topic: string) => analyze(request, null).points.filter((p) => p.topic === topic).map((p) => p.quote);
  it("does not take the date of an event as the deadline", () =>
    expect(quotes("We need a poster and 3 Instagram posts for our blood donation camp on 14 Feb 2027. Must be ready by 5 Feb.", "deadline")).toEqual(["Must be ready by 5 Feb"]));
  it("reads a list of features", () =>
    expect(quotes("Make a landing page with a hero section, pricing table and FAQ.", "features")).toEqual(["hero section", "pricing table", "FAQ"]));
  it("reads counted items", () => expect(quotes("We need a poster and 3 Instagram posts for our camp.", "deliverables")).toContain("3 Instagram posts"));
  it("shows sentences it could not sort", () =>
    expect(unsorted(analyze("Make a landing page. Use blue and white colours.", null))).toEqual(["Use blue and white colours."]));
});
