import type { Candidate, Point, Rejected } from "./types";
import { APPROX_RE, findWords, HEDGE_RE, LOOSE_RE, NEGATION_RE, VAGUE_RE } from "./words";
import { findDates, findMoney, RANGE_RE, RELATIVE_RE, specifics } from "./specifics";

/** Same characters for matching, ignoring only spacing and quote-mark or dash style. Keeps a map back to the original. */
function flatten(s: string) {
  let out = ""; const map: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s[i];
    if (/\s/.test(c)) { if (out.endsWith(" ") || out === "") continue; c = " "; }
    else if ("‘’`´".includes(c)) c = "'";
    else if ("“”".includes(c)) c = '"';
    else if ("–—".includes(c)) c = "-";
    out += c; map.push(i);
  }
  return { out, map };
}

export function locate(quote: string, request: string): { start: number; end: number } | null {
  const q = flatten(quote.trim()).out.trim();
  if (q.length < 2) return null;
  const r = flatten(request);
  const word = /\w/;
  for (let at = r.out.indexOf(q); at !== -1; at = r.out.indexOf(q, at + 1)) {
    const before = r.out[at - 1] ?? " ", after = r.out[at + q.length] ?? " ";
    // "art" must not match inside "smart"
    if ((word.test(before) && word.test(q[0])) || (word.test(after) && word.test(q[q.length - 1]))) continue;
    return { start: r.map[at], end: r.map[at + q.length - 1] + 1 };
  }
  return null;
}

/** The clause around a phrase, so that a "maybe" cut off the front of a quote is still seen. */
export function clauseAround(request: string, start: number, end: number): { start: number; end: number } {
  const stop = (i: number) => {
    const c = request[i];
    if (/[!?;\n]/.test(c)) return true;
    if (c === "." || c === ",") return !(/\d/.test(request[i - 1] ?? "") && /\d/.test(request[i + 1] ?? ""));
    return false;
  };
  let a = start, b = end;
  while (a > 0 && !stop(a - 1)) a--;
  while (b < request.length && !stop(b)) b++;
  const but = [...request.slice(a, start).matchAll(/\bbut\b/gi)].pop();
  if (but) a += but.index + 3;
  const butAfter = request.slice(end, b).search(/\bbut\b/i);
  if (butAfter >= 0) b = end + butAfter;
  while (a < start && /\s/.test(request[a])) a++;
  while (b > end && /\s/.test(request[b - 1])) b--;
  return { start: a, end: b };
}

const FILLER = new Set("the and for with that this will are our your their they them from have has into client user users customer customers website site app page pages should able need needs provide provides provided supply supplies include includes included project build online through using not".split(" "));
const stem = (w: string) => w.toLowerCase().replace(/(?:ies|es|s|ing|ed)$/, "").slice(0, 6);
const content = (s: string) => (s.match(/[A-Za-z]{3,}/g) ?? []).filter((w) => !FILLER.has(w.toLowerCase())).map(stem);

const list = (words: string[]) => [...new Set(words.map((w) => `“${w.toLowerCase()}”`))].join(" and ");

/**
 * The evidence gate. A suggestion only becomes Confirmed if every check passes.
 * Nothing the AI returns can skip this, because the AI is never asked for a status.
 */
export function gate(c: Candidate, request: string, source: Point["source"]): Point | Rejected {
  const at = locate(c.quote, request);
  // Check 1: is the phrase really in the request?
  if (!at) return { text: c.text, quote: c.quote, reason: "This phrase is not in the request" };

  const quote = request.slice(at.start, at.end);
  const base = { topic: c.topic, quote, ...at, source, id: `${c.topic}-${at.start}-${at.end}` };
  const negQuote = findWords(quote, NEGATION_RE).length > 0;
  const text = c.text.trim();
  const point = (status: Point["status"], reason?: string, t = text): Point => ({ ...base, text: t, status, reason, excluded: negQuote && status === "confirmed" && ["features", "deliverables", "technical"].includes(c.topic) });

  // Check 2: any number or date that the client never gave?
  const known = specifics(quote);
  const added = [...specifics(text)].filter((x) => !known.has(x));
  if (added.length) return point("unclear", "The suggested wording had a number or date that is not in this phrase", quote);

  // Check 3: vague, optional or open-ended wording, in the phrase or cut off from around it
  const cl = clauseAround(request, at.start, at.end);
  const clause = request.slice(cl.start, cl.end);
  const hedges = findWords(clause, HEDGE_RE).map((h) => h.word);
  if (hedges.length) return point("unclear", `${list(hedges)}: this is not settled yet`);
  const vague = [...findWords(quote, VAGUE_RE), ...findWords(quote, LOOSE_RE), ...findWords(quote, APPROX_RE)].map((h) => h.word);
  if (vague.length) return point("unclear", `${list(vague)} can mean different things to different people`);
  if (RANGE_RE.test(quote.replace(/\d{4}-\d{2}-\d{2}/g, ""))) return point("unclear", "This is a range, not one number");
  if (RELATIVE_RE.test(quote) && !findDates(quote).length) return point("unclear", "This does not name a calendar date");
  if (c.topic === "deadline" && !findDates(quote).length) return point("unclear", "This does not name a calendar date");
  if (c.topic === "budget" && !findMoney(quote).length && !/\d/.test(quote)) return point("unclear", "This does not give an amount");

  // Check 3b: a "no" that the suggestion left out would turn the meaning around
  const negClause = findWords(clause, NEGATION_RE).length > 0;
  if (negClause && !findWords(text, NEGATION_RE).length) return point("unclear", "The client’s sentence contains a “no” or “not” here", clause);

  // Wording that drifts away from the phrase is replaced by the phrase itself
  const said = new Set(content(quote)), claim = content(text);
  const extra = claim.filter((w) => !said.has(w));
  if (claim.length && extra.length > claim.length / 2) return point("confirmed", undefined, quote);
  return point("confirmed");
}

export const isPoint = (x: Point | Rejected): x is Point => "status" in x;
