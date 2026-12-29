/** Word lists used by the gate and the rules engine. Written by hand for this project. */

/** Descriptive words that mean different things to different people. */
export const VAGUE = [
  "modern", "simple", "clean", "nice", "professional", "beautiful", "attractive", "user-friendly", "user friendly",
  "basic", "premium", "unique", "creative", "eye-catching", "eye catching", "stylish", "elegant", "minimal", "minimalist",
  "sleek", "standard", "normal", "trendy", "classy", "high quality", "high-quality", "good looking", "good-looking",
  "fancy", "world-class", "good", "accha", "achha",
] as const;

/** Amounts and time words that cannot be priced or scheduled. */
export const LOOSE = [
  "asap", "jaldi", "thoda", "as soon as possible", "quickly", "quick", "urgent", "urgently", "soon", "fast", "immediately", "a few", "few", "some",
  "several", "a couple of", "many", "lots of", "etc", "and so on", "stuff", "something like", "similar to", "cheap",
  "affordable", "reasonable", "flexible", "low budget", "small budget", "tight budget", "not much", "approximately", "approx", "roughly",
  "or so", "whatever", "anything", "as needed", "the usual",
] as const;

/** Words that make a statement optional or undecided. */
export const HEDGE = [
  "maybe", "perhaps", "possibly", "if possible", "might", "may be", "probably", "hopefully", "ideally", "not sure", "unsure",
  "i think", "we think", "i guess", "would be nice", "nice to have", "optional", "optionally", "could be", "or maybe", "later",
  "not decided", "haven't decided", "have not decided", "undecided", "to be decided", "tbd", "eventually", "in future", "in the future",
  "someday", "either", "let me know", "you decide", "up to you", "considering", "thinking of", "thinking about",
] as const;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
const build = (list: readonly string[]) =>
  new RegExp(`(?<![\\w-])(?:${[...list].sort((a, b) => b.length - a.length).map(esc).join("|")})(?![\\w-])`, "gi");

export const VAGUE_RE = build(VAGUE);
export const LOOSE_RE = build(LOOSE);
/** "about 5 pages" is loose. "a page about our story" is not. */
export const APPROX_RE = /\b(?:about|around)(?=\s+(?:₹|rs\b|\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b))/gi;
export const HEDGE_RE = build(HEDGE);
export const NEGATION_RE = /(?<![\w-])(?:no|not|never|without|don['’]?t|do not|doesn['’]?t|won['’]?t|isn['’]?t|aren['’]?t|skip|exclude|excluding)(?![\w-])/gi;

/** Harmless uses that would otherwise trip the lists. */
const HARMLESS = /\b(?:fast[- ]food|nice to meet|good (?:morning|afternoon|evening|day)|about (?:us|me|page)|hope you(?:['’]re| are) (?:good|well)|sounds good|not only|no later than|how soon|how fast|a good (?:day|one))\b/gi;

export interface Hit { word: string; start: number; end: number }

export function findWords(text: string, re: RegExp): Hit[] {
  const masked = text.replace(HARMLESS, (m) => " ".repeat(m.length));
  return [...masked.matchAll(re)].map((m) => ({ word: text.slice(m.index, m.index + m[0].length), start: m.index, end: m.index + m[0].length }));
}
