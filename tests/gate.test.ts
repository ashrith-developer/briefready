import { describe, expect, it } from "vitest";
import { analyze, checkInput, isEmptyReview } from "../lib/analyze";
import { gate, isPoint, locate } from "../lib/gate";
import type { Candidate } from "../lib/types";
import { SAMPLES } from "./samples";

const bakery = SAMPLES[0].request;
const run = (c: Candidate, request = bakery) => gate(c, request, "ai");
const status = (c: Candidate, request = bakery) => { const r = run(c, request); return isPoint(r) ? r.status : "removed"; };

describe("check 1: the phrase must be real", () => {
  it("removes a point with an invented phrase", () => expect(status({ topic: "features", text: "Live chat", quote: "add live chat" })).toBe("removed"));
  it("removes a changed phrase", () => expect(status({ topic: "deliverables", text: "6 pages", quote: "6 pages: Home, Menu" })).toBe("removed"));
  it("ignores spacing and quote-mark style only", () => {
    expect(locate("We'll  send the photos", bakery)).not.toBeNull();
    expect(locate("we'll send the photos", bakery)).toBeNull();
  });
  it("does not match inside another word", () => expect(locate("art", "a smart site")).toBeNull());
});

describe("check 2: no new numbers or dates", () => {
  it("rejects a date the client never gave", () => expect(status({ topic: "deadline", text: "Deadline is 7 February", quote: "before Valentine’s week" })).toBe("unclear"));
  it("rejects a page count that is not in the phrase", () => expect(status({ topic: "deliverables", text: "5 page website", quote: "website for our bakery" })).toBe("unclear"));
  it("treats five and 5 as the same number", () => expect(status({ topic: "deliverables", text: "5 pages", quote: "five pages" }, "We need five pages for a school site.")).toBe("confirmed"));
  it("treats 25k and 25,000 as the same amount", () => expect(status({ topic: "budget", text: "Budget ₹25,000", quote: "budget is 25k" }, "Our budget is 25k in total.")).toBe("confirmed"));
});

describe("check 3: vague, optional and reversed wording", () => {
  it("catches a maybe that the AI cut off", () => expect(status({ topic: "features", text: "Online payment", quote: "online payment" })).toBe("unclear"));
  it("catches a missing no", () => expect(status({ topic: "features", text: "Blog", quote: "need a blog" }, "It is a shop site. We don't need a blog.")).toBe("unclear"));
  it("keeps an honest exclusion", () => {
    const r = run({ topic: "features", text: "No blog", quote: "We don't need a blog" }, "It is a shop site. We don't need a blog.");
    expect(isPoint(r) && r.status === "confirmed" && r.excluded).toBe(true);
  });
  it("needs a calendar date for a deadline", () => expect(status({ topic: "deadline", text: "By Friday", quote: "by Friday" }, "Send the logo by Friday.")).toBe("unclear"));
  it("does not trip on a page called About", () => expect(status({ topic: "deliverables", text: "5 pages", quote: "5 pages: Home, Menu, About, Gallery and Contact" })).toBe("confirmed"));
});

describe("wording drift", () => {
  it("falls back to the client's own words", () => {
    const r = run({ topic: "purpose", text: "Scalable cloud commerce platform", quote: "website for our bakery" });
    expect(isPoint(r) && r.text).toBe("website for our bakery");
  });
});

describe("a misbehaving AI cannot change the outcome", () => {
  it("keeps doubt when AI and rules disagree, and drops invented points", () => {
    const r = analyze(bakery, [
      { topic: "features", text: "Online payment", quote: "maybe online payment later" },
      { topic: "budget", text: "Budget ₹50,000", quote: "budget is ₹50,000" },
      { topic: "deadline", text: "Before 14 February", quote: "before Valentine’s week" },
    ]);
    expect(r.points.filter((p) => p.status === "confirmed" && /payment|Valentine|50,000/.test(p.quote + p.text))).toEqual([]);
    expect(r.rejected).toHaveLength(1);
    expect(r.missing.some((m) => m.topic === "budget")).toBe(true);
  });
});

describe("input problems", () => {
  it.each([["", "empty"], ["   ", "empty"], ["hi there", "short"], ["a ".repeat(5000), "long"], ["Build a modern website quickly", null]])("%#", (t, want) => expect(checkInput(t)).toBe(want));
  it("does not make a brief out of small talk", () => expect(isEmptyReview(analyze("Hey, how are you? Shall we meet for coffee tomorrow evening?", null))).toBe(true));
});
