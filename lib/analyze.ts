import type { Candidate, Missing, Point, Rejected, Review } from "./types";
import { gate, isPoint } from "./gate";
import { extract, looksLikeProject, projectKind } from "./rules";
import { TOPICS } from "./topics";

export const MAX_CHARS = 8000;

export type Problem = "empty" | "short" | "long";
export function checkInput(text: string): Problem | null {
  const t = text.trim();
  if (!t) return "empty";
  if (t.length > MAX_CHARS) return "long";
  if (t.length < 12 || t.split(/\s+/).length < 3) return "short";
  return null;
}

const overlaps = (a: Point, b: Point) => a.start < b.end && b.start < a.end;

/** Turns suggestions into a review. Pass null when no AI was used. */
export function analyze(request: string, ai: Candidate[] | null): Review {
  const rejected: Rejected[] = [];
  const run = (cs: Candidate[], source: Point["source"]) => cs.flatMap((c) => {
    const r = gate(c, request, source);
    if (isPoint(r)) return [r];
    rejected.push(r);
    return [];
  });
  const rules = run(extract(request), "rules");
  const points: Point[] = [];
  for (const p of run(ai ?? [], "ai")) {
    if (p.topic === "wording" && p.status === "confirmed") continue;
    const clash = rules.find((r) => overlaps(r, p) && r.status === "unclear" && (r.topic === p.topic || r.topic === "wording"));
    // If the rules see doubt in the same words, doubt wins
    if (clash && p.status === "confirmed" && clash.topic === p.topic) continue;
    if (points.some((q) => q.topic === p.topic && overlaps(q, p))) continue;
    points.push(p);
  }
  for (const r of rules) if (!points.some((p) => overlaps(p, r) && (p.topic === r.topic || r.topic === "wording" || (p.source === "ai" && p.quote.includes(r.quote))))) points.push(r);
  points.sort((a, b) => a.start - b.start);
  return { request, mode: ai ? "ai" : "rules", points, missing: findMissing(points, projectKind(request)), rejected };
}

const hasText = (p: Point) => /\b(?:text|copy|content|write|writing|write-?ups?|descriptions?|words)\b/i.test(p.quote);
const hasImages = (p: Point) => /\b(?:photo\w*|images?|pictures?|pics|logos?|content|graphics)\b/i.test(p.quote);

/** Topics that no point covers. An unclear point counts as mentioned, so it is asked about, not listed as missing. */
export function findMissing(points: Point[], kind: "software" | "design" = "software"): Missing[] {
  return TOPICS.flatMap((t) => {
    const mine = points.filter((p) => p.topic === t.id);
    const one = (id: string, label: string, question: string) => [{ id, topic: t.id, label, why: t.why, question }];
    if (t.id === "content") {
      if (!mine.length) return one("content", t.label, t.question);
      if (!mine.some(hasText)) return one("content-text", "Who writes the text", "Who will write the text?");
      if (!mine.some(hasImages)) return one("content-images", "Who supplies the images", "Who will supply the images?");
      return [];
    }
    if (kind === "design") {
      if (t.id === "features") return [];
      if (t.id === "deliverables" && !mine.length) return one(t.id, t.label, "Which versions, sizes and number of designs do you need?");
      if (t.id === "technical" && !mine.length) return one(t.id, "File formats", "Which file formats do you need, and where will the design be used?");
    }
    if (t.id === "deliverables" && mine.length && !mine.some((p) => /page|screen|\d/i.test(p.quote)) && mine.every((p) => p.status === "confirmed"))
      return one("deliverables-size", "How big it is", "How many pages, screens or items do you need, and what are they?");
    return mine.length ? [] : one(t.id, t.label, t.question);
  });
}

/** Sentences that no point came from. They are shown to the user, so nothing is dropped silently. */
export function unsorted(r: Review): string[] {
  const out: string[] = [];
  for (const m of r.request.matchAll(/[^.!?\n]+(?:[.!?](?!\s|$)[^.!?\n]*)*[.!?]?/g)) {
    const a = m.index, b = a + m[0].length, t = m[0].trim();
    if (t.split(/\s+/).length < 3 || /^(?:hi|hello|hey|dear|thanks|thank you|regards|subject|please let me know|hope)\b/i.test(t)) continue;
    if (!r.points.some((p) => p.start < b && p.end > a)) out.push(t);
  }
  return out;
}

/** True when the text has nothing to do with a project, so no brief should be shown. */
export const isEmptyReview = (r: Review) => !looksLikeProject(r.request) || r.points.every((p) => p.topic === "wording");
