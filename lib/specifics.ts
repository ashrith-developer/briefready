/** Finding numbers, dates and money. Used by the gate (nothing new may appear) and by the Guess Check. */

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100,
};
export const NUM = `(?:\\d+|${Object.keys(NUM_WORDS).join("|")})`;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

export const toNumber = (s: string): number => NUM_WORDS[s.toLowerCase()] ?? Number(s.replace(/,/g, ""));

export interface DateHit { day: number; month: number; year?: number; text: string; index: number }

const DATE_RE = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\b(?:,?\\s+(\\d{4}))?|\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?|\\b(\\d{4})-(\\d{2})-(\\d{2})\\b|\\b(\\d{1,2})[/.](\\d{1,2})[/.](\\d{2,4})\\b`, "gi");

export function findDates(text: string): DateHit[] {
  return [...text.matchAll(DATE_RE)].flatMap((m) => {
    const mon = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
    let day: number, month: number, year: string | undefined;
    if (m[1]) [day, month, year] = [+m[1], mon(m[2]), m[3]];
    else if (m[4]) [day, month, year] = [+m[5], mon(m[4]), m[6]];
    else if (m[7]) [day, month, year] = [+m[9], +m[8], m[7]];
    else [day, month, year] = [+m[10], +m[11], m[12].length === 2 ? `20${m[12]}` : m[12]]; // day first, as written in India
    if (day < 1 || day > 31 || month < 1 || month > 12) return [];
    return [{ day, month, year: year ? +year : undefined, text: m[0], index: m.index }];
  });
}

/** Words that point at a date without naming one. */
export const RELATIVE_RE = /\b(?:today|tonight|tomorrow|(?:this|next|coming)\s+(?:week|weekend|month|year|mon|tues|wednes|thurs|fri|satur|sun)\w*|(?:by|before|on)\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:in|within)\s+(?:a|an|\d+|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*(?:-|to)\s*\d+)?\s+(?:days?|weeks?|months?)|(?:end|start|middle)\s+of\s+(?:the\s+)?(?:week|month|year|\w+))\b/i;

export const MONEY_RE = /(?:₹|rs\.?|inr|\$|usd|€|£)\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?)?\b|\b(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?)?\s*(?:₹|rs\b\.?|inr\b|rupees\b|dollars\b|usd\b)|\b(\d[\d,]*(?:\.\d+)?)\s*(k|lakhs?|lacs?)\b/gi;

export function findMoney(text: string): { amount: number; index: number; text: string }[] {
  return [...text.matchAll(MONEY_RE)].map((m) => {
    const n = Number((m[1] ?? m[3] ?? m[5]).replace(/,/g, ""));
    const unit = (m[2] ?? m[4] ?? m[6] ?? "").toLowerCase();
    return { amount: n * (/^(k|th)/.test(unit) ? 1e3 : /^la/.test(unit) ? 1e5 : 1), index: m.index, text: m[0] };
  });
}

/** Two numbers joined as a range, such as "4-5 pages" or "4 to 5 pages". */
export const RANGE_RE = new RegExp(`\\b${NUM}\\s*(?:-|–|to|or)\\s*${NUM}\\b`, "i");

/** Every number and month in a text, in a comparable form. */
export function specifics(text: string): Set<string> {
  const out = new Set<string>();
  for (const d of findDates(text)) { out.add(`n${d.day}`); out.add(`m${d.month}`); if (d.year) out.add(`n${d.year}`); }
  for (const m of findMoney(text)) out.add(`n${m.amount}`);
  const rest = text.replace(MONEY_RE, " ").replace(DATE_RE, " ");
  for (const m of rest.matchAll(new RegExp(`\\b${NUM}\\b|\\d[\\d,]*`, "gi"))) out.add(`n${toNumber(m[0])}`);
  for (const m of rest.matchAll(new RegExp(`\\b${MONTH}\\b`, "gi"))) if (!/^(may|mar)$/i.test(m[0]) || /^[A-Z]/.test(m[0])) out.add(`m${MONTHS.indexOf(m[0].slice(0, 3).toLowerCase()) + 1}`);
  return out;
}
