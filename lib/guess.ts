import type { GuessKey, Guesses, GuessResult, Point, Review, TopicId } from "./types";
import { findDates, findMoney, NUM, toNumber } from "./specifics";

/** The Guess Check: compares what the freelancer assumed with what the client really said. */

export const GUESS_TOPIC: Record<GuessKey, TopicId> = { pages: "deliverables", deadline: "deadline", text: "content", budget: "budget", done: "done" };
const LABEL: Record<GuessKey, string> = { pages: "Pages or screens", deadline: "Deadline", text: "Who writes the text", budget: "Budget", done: "Finished when" };
const TEXT = { client: "The client", me: "I will" } as const;
const DONE = { live: "It is live or delivered", approved: "The client approves it", handover: "Everything is handed over" } as const;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function pagesIn(quote: string): number | undefined {
  const n = quote.match(new RegExp(`\\b(${NUM})[\\s-]*(?:\\w+\\s+)?(?:web)?(?:pages?|pager|screens?)\\b`, "i"));
  if (n) return toNumber(n[1]);
  const list = quote.match(/pages?\s*(?:[:(–-]|like|such as|namely|are|should be|will be|including)\s*(.+)$/i);
  return list ? list[1].split(/,|\band\b|&/i).filter((x) => x.trim()).length : undefined;
}

function writer(quote: string): "client" | "me" | undefined {
  if (!/\b(?:text|copy|content|write|writing|write-?ups?|descriptions?)\b/i.test(quote)) return undefined;
  if (/\byou(?:['’]ll)?\b(?!r)/i.test(quote)) return "me";
  if (/\b(?:we|i|our|my|us)\b|\bready\b|\bby\s+\w|\battached\b/i.test(quote)) return "client";
}

function doneIn(quote: string): Guesses["done"] {
  if (/\b(?:approv|happy|sign)/i.test(quote)) return "approved";
  if (/\b(?:source|hand(?:ed)?\s?over|files|training)\b/i.test(quote)) return "handover";
  if (/\b(?:live|launch|online|deliver)/i.test(quote)) return "live";
}

const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const day = (iso: string) => { const [, m, d] = iso.split("-").map(Number); return `${d} ${MONTH[m - 1]}`; };

export function checkGuesses(g: Guesses, review: Review): GuessResult[] {
  const settled = (k: GuessKey) => review.points.filter((p) => p.topic === GUESS_TOPIC[k] && p.status === "confirmed" && !p.excluded);
  const vague = (k: GuessKey) => review.points.find((p) => p.topic === GUESS_TOPIC[k] && p.status === "unclear" &&
    (k !== "pages" || /page|screen/i.test(p.quote)) && (k !== "text" || writer(p.quote)));

  const judge = (key: GuessKey, guess: string, read: (p: Point) => boolean | undefined): GuessResult => {
    const base = { key, label: LABEL[key], guess };
    for (const p of settled(key)) {
      const same = read(p);
      if (same !== undefined) return { ...base, verdict: same ? "said" : "different", quote: p.quote };
    }
    const v = vague(key);
    return v ? { ...base, verdict: "guess", quote: v.quote, vague: true } : { ...base, verdict: "guess" };
  };
  const out: GuessResult[] = [];
  if (g.pages) out.push(judge("pages", String(g.pages), (p) => { const n = pagesIn(p.quote); return n === undefined ? undefined : n === g.pages; }));
  if (g.deadline) {
    const [y, m, d] = g.deadline.split("-").map(Number);
    out.push(judge("deadline", day(g.deadline), (p) => { const x = findDates(p.quote)[0]; return x ? x.day === d && x.month === m && (!x.year || x.year === y) : undefined; }));
  }
  if (g.budget) out.push(judge("budget", money(g.budget), (p) => { const x = findMoney(p.quote); return x.length ? x.some((a) => a.amount === g.budget) : undefined; }));
  if (g.text) out.push(judge("text", TEXT[g.text], (p) => { const w = writer(p.quote); return w ? w === g.text : undefined; }));
  if (g.done) out.push(judge("done", DONE[g.done], (p) => { const x = doneIn(p.quote); return x ? x === g.done : undefined; }));
  return out;
}
