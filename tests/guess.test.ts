import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { briefText, buildChecklist, buildFields, buildQuestions, TBC } from "../lib/brief";
import { checkGuesses } from "../lib/guess";
import { SAMPLES } from "./samples";

const bakery = analyze(SAMPLES[0].request, null), clinic = analyze(SAMPLES[2].request, null);
const verdicts = (g: Parameters<typeof checkGuesses>[0], r = bakery) => Object.fromEntries(checkGuesses(g, r).map((x) => [x.key, x.verdict]));

describe("Guess Check", () => {
  it("matches the example in the Round 1 plan", () =>
    expect(verdicts({ pages: 5, deadline: "2027-01-17", text: "client" })).toEqual({ pages: "said", deadline: "guess", text: "guess" }));
  it("shows when the client said something else", () =>
    expect(verdicts({ pages: 8, deadline: "2027-01-25", budget: 40000, text: "me" }, clinic)).toEqual({ pages: "different", deadline: "different", budget: "different", text: "different" }));
  it("accepts guesses the client did state", () =>
    expect(verdicts({ pages: 3, deadline: "2027-01-20", budget: 25000, text: "client" }, clinic)).toEqual({ pages: "said", deadline: "said", budget: "said", text: "said" }));
  it("skips what the user skipped", () => expect(checkGuesses({}, bakery)).toEqual([]));
});

describe("brief", () => {
  const fields = buildFields(bakery);
  it("fills only confirmed details", () => {
    expect(fields.find((f) => f.id === "budget")?.value).toBe(TBC);
    expect(fields.find((f) => f.id === "deadline")?.value).toBe(TBC);
    expect(fields.find((f) => f.id === "content")?.value).toContain("We’ll send the photos");
  });
  it("lists each named page", () => expect(buildChecklist(bakery).map((i) => i.text)).toEqual(["Home page", "Menu page", "About page", "Gallery page", "Contact page", "Send cake orders through a form"]));
  it("puts unsupported guesses first and asks at most seven questions", () => {
    const qs = buildQuestions(bakery, checkGuesses({ text: "client" }, bakery));
    expect(qs[0].text).toMatch(/write the text/);
    expect(qs.length).toBeLessThanOrEqual(7);
  });
  it("copies as plain text", () => expect(briefText(fields, buildChecklist(bakery), new Set(), new Set(["budget"]))).toContain("Budget (edited by me)"));
});
