import type { GuessResult, Question, Review, TopicId } from "./types";
import { TOPICS, topic } from "./topics";
import { GUESS_TOPIC, pagesIn } from "./guess";
import { findWords, VAGUE_RE } from "./words";

export const TBC = "To be confirmed";
export const MAX_QUESTIONS = 7;

export interface Field { id: string; label: string; value: string }
export interface Item { id: string; text: string }

const FIELD_ORDER: TopicId[] = ["purpose", "deliverables", "features", "content", "deadline", "budget", "ownership", "technical", "approval", "done"];

/** Draft brief. Uses confirmed points only. Everything else reads "To be confirmed". */
export function buildFields(review: Review): Field[] {
  const fields = FIELD_ORDER.flatMap((id): Field[] => {
    const t = topic(id)!;
    const mine = review.points.filter((p) => p.topic === id);
    const sure = mine.filter((p) => p.status === "confirmed" && !p.excluded).map((p) => p.text);
    const open = mine.some((p) => p.status === "unclear") || review.missing.some((m) => m.topic === id);
    if (!sure.length && !open) return [];
    const openLabels = [...mine.filter((p) => p.status === "unclear").map((p) => `“${p.quote}”`), ...review.missing.filter((m) => m.topic === id && sure.length).map((m) => m.label)];
    const lines = [...sure];
    if (!sure.length) lines.push(TBC);
    else if (openLabels.length) lines.push(...openLabels.map((l) => `${TBC}: ${l}`));
    return [{ id, label: t.field, value: lines.join("\n") }];
  });
  const not = review.points.filter((p) => p.excluded);
  if (not.length) fields.splice(3, 0, { id: "excluded", label: "Not included", value: not.map((p) => p.text).join("\n") });
  return fields;
}

/** Deliverables checklist. Named pages become one item each. */
export function buildChecklist(review: Review): Item[] {
  return review.points.filter((p) => p.status === "confirmed" && !p.excluded && ["deliverables", "features"].includes(p.topic)).flatMap((p) => {
    const names = p.topic === "deliverables" && pagesIn(p.quote) ? p.quote.match(/(?:pages?|screens?)\s*(?:[:(–-]|like|such as|namely|are|should be|will be|including)\s*(.+)$/i)?.[1] : undefined;
    const parts = names?.replace(/\)$/, "").split(/,|\s+and\s+|&/).map((s) => s.trim()).filter(Boolean) ?? [];
    return parts.length > 1 ? parts.map((n, i) => ({ id: `${p.id}-${i}`, text: `${n.charAt(0).toUpperCase()}${n.slice(1)} page` })) : [{ id: p.id, text: p.text }];
  });
}

const ASK: Partial<Record<TopicId, string>> = {
  deadline: "What exact date must this be ready?",
  deliverables: "Exactly how many do you need, and what are they?",
  budget: "What is the most you can spend?",
  content: "Who will provide this, and by when?",
  features: "Do you want this in the first version?",
};

/** Short, ranked questions. Guesses the client never backed come first, then whatever blocks a price or start date. */
export function buildQuestions(review: Review, guesses: GuessResult[]): Question[] {
  const risky = new Set(guesses.filter((g) => g.verdict !== "said").map((g) => GUESS_TOPIC[g.key]));
  const all: (Question & { rank: number })[] = [];
  const push = (id: string, t: TopicId, text: string, why: string, extra = 0) => {
    const fromGuess = risky.has(t);
    all.push({ id, text, why, fromGuess, rank: (topic(t)?.priority ?? 5.5) + extra - (fromGuess ? 20 : 0) });
  };
  for (const p of review.points.filter((p) => p.status === "unclear" && p.topic !== "wording"))
    push(p.id, p.topic, `You wrote “${p.quote}”. ${ASK[p.topic] ?? "Can you tell me exactly what you want here?"}`, topic(p.topic)?.why ?? "");
  for (const m of review.missing) push(m.id, m.topic, m.question, m.why, 0.1);

  const loose = review.points.filter((p) => p.topic === "wording");
  const quoted = (ps: typeof loose) => [...new Set(ps.map((p) => `“${p.quote.toLowerCase()}”`))].slice(0, 3).join(" and ");
  const style = loose.filter((p) => findWords(p.quote, VAGUE_RE).length), other = loose.filter((p) => !style.includes(p));
  if (style.length) push("style", "wording", `You wrote ${quoted(style)}. Can you share two or three examples you like?`, "People picture different things when they read these words.");
  if (other.length) push("loose", "wording", `You wrote ${quoted(other)}. Can you be more exact?`, "This cannot be priced or planned as it is.");
  // One question for a topic is enough when an unclear phrase already asks about it
  const seen = new Set<string>();
  return all.sort((a, b) => a.rank - b.rank).filter((q) => !seen.has(q.text) && seen.add(q.text)).slice(0, MAX_QUESTIONS).map(({ rank: _rank, ...q }) => q);
}

export function questionsText(qs: { text: string }[]): string {
  return `Hi, thanks for the details. Before I give you a price, could you help me with ${qs.length === 1 ? "one question" : `these ${qs.length} questions`}?\n\n${qs.map((q, i) => `${i + 1}. ${q.text}`).join("\n")}\n\nThank you!`;
}

export function briefText(fields: Field[], checklist: Item[], done: Set<string>, edited: Set<string>): string {
  const body = fields.map((f) => `${f.label}${edited.has(f.id) ? " (edited by me)" : ""}\n${f.value.split("\n").map((l) => `- ${l}`).join("\n")}`).join("\n\n");
  const items = checklist.length ? checklist.map((i) => `[${done.has(i.id) ? "x" : " "}] ${i.text}`).join("\n") : TBC;
  return `PROJECT BRIEF (DRAFT)\n\n${body}\n\nDeliverables checklist\n${items}`;
}
export const TOPIC_COUNT = TOPICS.length;
