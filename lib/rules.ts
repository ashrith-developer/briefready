import type { Candidate, TopicId } from "./types";
import { clauseAround } from "./gate";
import { APPROX_RE, findWords, HEDGE_RE, LOOSE_RE, NEGATION_RE, VAGUE_RE } from "./words";
import { findDates, findMoney, NUM, RELATIVE_RE } from "./specifics";

/**
 * Finds plainly stated points without any AI. It runs on every request:
 * next to the AI as a safety net, and alone when the AI is off or unavailable.
 * Whatever it finds still has to pass the same evidence gate.
 */

const THING = "(?:web\\s?site|web\\s?page|landing page|site|web app|mobile app|app|application|online (?:store|shop)|e-?commerce (?:store|site)|store|portfolio|blog|dashboard|portal|platform|logo|brochure|poster|flyer|banner|video|menu card|business card|chatbot|bot|presentation|newsletter|brand(?:ing)? kit|software|system|tool)s?";
const FEATURES = "(?:online payments?|payment gateway|payments?|online (?:orders?|ordering|booking)|(?:contact|order|booking|enquiry|inquiry|feedback|registration|sign-?up) forms?|table (?:booking|reservations?)|appointment booking|bookings?|reservations?|log-?in|sign-?in|user accounts?|admin panel|search bar|search|shopping cart|cart|checkout|live chat|chat support|whatsapp (?:button|link|chat|integration)|newsletter sign-?up|google maps?|location map|photo gallery|image gallery|reviews|testimonials|push notifications|notifications|email alerts|order tracking|delivery tracking|social media links|multi-?language|dark mode|analytics|discount codes?|coupons?|faq section|blog section|blog|file upload|reports?)";
const TECH = "(?:wordpress|shopify|wix|webflow|squarespace|react(?: native)?|next\\.?js|angular|vue|flutter|php|laravel|django|python|node(?:\\.?js)?|android|ios|iphone|play store|app store|domain(?: name)?|hosting|mobile[- ]friendly|responsive|(?:work|open|look)s?(?: \\w+)? on (?:mobile|phones?|tablets?)|canva|figma|photoshop|psd|svg|png|mp4|a4|a5)";
const GIVER = "(?:we|i|you|they|client|our (?:team|designer|photographer)|my (?:team|designer|photographer|brother|sister|friend))";
const MATERIAL = "(?:photos?|photographs?|images?|pictures?|pics|text|copy|content|write-?ups?|logos?|videos?|menu|product (?:list|details|descriptions?)|descriptions?|brand (?:colou?rs|guidelines|guide))";

const re = (s: string) => new RegExp(s, "gi");
const tidy = (s: string) => { const t = s.trim().replace(/\s+/g, " ").replace(/[,:;.\s]+$/, ""); return t.charAt(0).toUpperCase() + t.slice(1); };

export function extract(request: string): Candidate[] {
  const found: (Candidate & { start: number; end: number })[] = [];
  const free = (a: number, b: number) => !found.some((f) => a < f.end && b > f.start);
  const add = (t: TopicId, start: number, end: number) => {
    while (start < end && /[\s,;:.-]/.test(request[start])) start++;
    while (end > start && /[\s,;:.-]/.test(request[end - 1])) end--;
    // A polite tail is not part of the requirement
    const tail = request.slice(start, end).search(/\s+(?:please|pls|plz|thanks|thank you)\b.*$/i);
    if (tail > 0) end = start + tail;
    if (end - start < 2 || !free(start, end)) return;
    const quote = request.slice(start, end);
    found.push({ topic: t, text: tidy(quote), quote, start, end });
  };
  const addClause = (t: TopicId, at: number, to: number) => { const c = clauseAround(request, at, to); add(t, c.start, c.end); };
  /** Uses the whole clause when it holds a "no" or a "maybe", so the meaning is kept. */
  const addPhrase = (t: TopicId, at: number, to: number) => {
    const c = clauseAround(request, at, to), clause = request.slice(c.start, c.end);
    if (findWords(clause, NEGATION_RE).length || findWords(clause, HEDGE_RE).length) add(t, c.start, c.end);
    else add(t, at, to);
  };

  const addContent = (at: number, to: number) => {
    const c = clauseAround(request, at, to);
    addPhrase("content", at, findDates(request.slice(to, c.end)).length ? c.end : to);
  };
  // Who provides what. This runs first, so "we will send photos by 5 January" is not taken as the project deadline
  for (const m of request.matchAll(re(`\\b${GIVER}(?:['’]ll| will| can| have| already have| shall| should)?\\b[^.,;!?\\n]{0,25}\\b(?:send|provide|share|supply|give|write|upload|have|ready|take|need)\\b[^.;!?\\n]{0,60}?\\b${MATERIAL}\\b(?:\\s*(?:,|and|&)\\s*(?:the |our |all )?${MATERIAL}\\b)*`))) addContent(m.index, m.index + m[0].length);
  for (const m of request.matchAll(re(`\\b(?:content|text|copy|photos|images|logo)\\b[^.,;!?\\n]{0,20}\\b(?:is|are|will be)\\b[^.,;!?\\n]{0,15}\\b(?:ready|(?:provided|written|supplied|sent|given)(?: by [^.,;!?\\n]{2,40})?|attached(?: \\w+)?|with us|from (?:us|you|me))\\b`))) addContent(m.index, m.index + m[0].length);

  // Deadline: real dates first, then words about time
  for (const d of findDates(request)) {
    const c = clauseAround(request, d.index, d.index + d.text.length);
    // "our camp on 14 Feb" is the date of an event. It is only a deadline if the client says so.
    if (/\b(?:by|before|until|till|tak|due|deadline|need(?:ed)?|want|ready|live|launch\w*|deliver\w*|finish\w*|complete\w*|done|last date|latest|submit\w*)\b/i.test(request.slice(c.start, d.index + d.text.length + 25)) && !/\bfor\b[^,]*\bon\s*$/i.test(request.slice(c.start, d.index))) add("deadline", c.start, c.end);
  }
  for (const m of request.matchAll(re("\\b(?:asap|jaldi(?: se)?|as soon as possible|urgent(?:ly)?|quickly|immediately|deadline|launch(?:ing)? (?:by|on|before)|(?:need|want|ready|done|finished|live|delivered)[^.,;!?\\n]{0,20}\\b(?:by|before|within|in time for|soon))\\b"))) {
    if (free(m.index, m.index + m[0].length)) {
      let c = clauseAround(request, m.index, m.index + m[0].length);
      // "ASAP, before Valentine's week if possible" is one statement
      const next = request.slice(c.end).match(/^,\s*((?:by|before|within|ideally|preferably)\b[^.;!?\n,]*)/i);
      if (next) c = { start: c.start, end: c.end + next[0].length };
      // Keep the project itself out of "Build a modern website quickly"
      if (/^(?:quickly|jaldi|urgently|immediately|asap|as soon as possible|soon)$/i.test(m[0]) && new RegExp(`\\b${THING}\\b`, "i").test(request.slice(c.start, m.index))) add("deadline", m.index, c.end);
      else add("deadline", c.start, c.end);
    }
  }
  for (const m of request.matchAll(new RegExp(RELATIVE_RE.source, "gi"))) addClause("deadline", m.index, m.index + m[0].length);

  // Budget
  for (const m of findMoney(request)) addClause("budget", m.index, m.index + m.text.length);
  for (const m of request.matchAll(re("\\b(?:budget|price range|can(?:not|'t|’t)? (?:pay|spend|afford)|cheap|affordable)\\b"))) addClause("budget", m.index, m.index + m[0].length);

  // Pages and screens, with their names when listed
  for (const m of request.matchAll(re(`\\b(?:(?:a|an|about|around|approx(?:imately)?|maybe|at least|up to|a few|few|some|several|many)\\s+)*(?:${NUM}\\s*(?:-|–|to|or)\\s*)?(?:${NUM}[\\s-]*)?(?:web)?(?:pages?|pager|screens?)\\b(\\s*(?:[:(–-]|like|such as|namely|are|should be|will be|including)\\s*[^.!?;\\n]+)?`))) {
    const counted = new RegExp(`${NUM}`, "i").test(m[0]) || /few|some|several|many/i.test(m[0]);
    if (counted || (m[1] && /,|\band\b/.test(m[1]))) addPhrase("deliverables", m.index, m.index + m[0].length);
  }

  for (const m of request.matchAll(re(`\\buse (?:our|my) (?:existing |own |current )?${MATERIAL}\\b(?: \\(attached\\))?`))) addContent(m.index, m.index + m[0].length);

  // Counted items, such as "3 Instagram posts"
  for (const m of request.matchAll(re(`\\b${NUM}\\s+(?:[a-z]+\\s+){0,2}(?:posts?|posters?|reels?|videos?|logos?|designs?|banners?|flyers?|slides?|articles?|stories|illustrations?|emails?|templates?|products?)\\b`))) addPhrase("deliverables", m.index, m.index + m[0].length);

  // Approval, done and ownership are only taken from direct statements
  for (const m of request.matchAll(re("\\b(?:approv(?:e|es|al|ed by)|sign(?:s)?[- ]?off|final (?:say|decision)|rounds? of (?:changes|revisions?|edits)|revisions?)\\b"))) addClause("approval", m.index, m.index + m[0].length);
  for (const m of request.matchAll(re("\\b(?:(?:done|finished|complete[d]?) (?:when|once|means)|final delivery|hand(?:ed)? ?over (?:when|once|after))\\b"))) addClause("done", m.index, m.index + m[0].length);
  for (const m of request.matchAll(re("\\b(?:source (?:code|files?)|own(?:s|ership)?(?: of)? (?:the |all )?(?:code|files|rights|design|domain)|full rights|copyright|admin access|in (?:our|my) name)\\b"))) addClause("ownership", m.index, m.index + m[0].length);

  // What people must be able to do
  for (const m of request.matchAll(re("\\b(?:be able to|(?:(?:customer|user|visitor|client|guest|student|patient|member|parent|buyer|seller|teacher|admin)s?|people|they) (?:can|must|should|will|need to))\\s+(?!be able)([^.,;!?\\n]{4,90})"))) {
    const at = m.index + m[0].length - m[1].length;
    const and = m[1].search(/\s+and\s+(?:also\s+)?(?:we|i|you|it|the|customers|users|people|visitors|guests|students|parents|patients|members|teachers|admins?|staff)\b/i);
    addPhrase("features", at, at + (and > 0 ? and : m[1].length));
  }
  // "with a hero section, pricing table and FAQ"
  for (const m of request.matchAll(/\b(?:with|(?:should|must|will|to|needs? to) (?:have|include)|includes?|including|there (?:should|must|will) be)\s+([^.;:!?\n]{3,160})/gi)) {
    let at = m.index + m[0].length - m[1].length;
    for (const part of m[1].split(/(\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)/)) {
      const item = part.replace(/^(?:an?|the|also)\s+/i, ""), from = at + part.length - item.length;
      at += part.length;
      const words = item.trim().split(/\s+/).length;
      if (!/[a-z]{3}/i.test(item) || /^\s*,?\s*(?:and)?\s*$/i.test(part) || words > 12) continue;
      if (/^(?:me|us|you|it|this|that|our|my|your|budget|in|on|by|before|the)\b/i.test(item) || new RegExp(`^(?:${NUM}\\s+)?(?:pages?|screens?)\\b`, "i").test(item)) continue;
      addPhrase("features", from, from + item.length);
    }
  }
  for (const m of request.matchAll(re(`\\b${FEATURES}\\b`))) addPhrase("features", m.index, m.index + m[0].length);

  // Technical needs
  for (const m of request.matchAll(re(`(?<![\\w-])${TECH}(?:\\s*(?:,|and|&|or)\\s*${TECH})*(?![\\w-])`))) {
    const c = clauseAround(request, m.index, m.index + m[0].length);
    if (free(c.start, c.end)) add("technical", c.start, c.end);
    else if (!found.some((f) => f.topic !== "deadline" && f.topic !== "budget" && m.index < f.end && m.index + m[0].length > f.start)) {
      // File formats often sit in the same sentence as the date
      const quote = request.slice(m.index, m.index + m[0].length);
      found.push({ topic: "technical", text: tidy(quote), quote, start: m.index, end: m.index + m[0].length });
    }
  }

  // The project itself, and who it is for
  const thing = [...request.matchAll(re(`\\b${THING}\\b(\\s+for\\s+(?!(?:me|us|this|that|it)\\b)[^.,;:!?\\n]{2,70})?`))].filter((m) => free(m.index, m.index + m[0].length));
  const main = thing.find((m) => m[1]) ?? thing[0];
  if (main) {
    let tail = main[1] ?? "";
    const cut = tail.search(/\s+(?:with|where|that|which|and|so|by|before|to|in|asap|quickly|who|urgently|soon)\b/i);
    if (cut > 0) tail = tail.slice(0, cut);
    const end = main.index + main[0].length - (main[1]?.length ?? 0) + tail.length;
    add(tail ? "purpose" : "deliverables", main.index, end);
  }
  if (!found.some((f) => f.topic === "purpose")) {
    const m = request.match(/\bfor (?:our|my) [^.,;:!?\n]{3,60}?(?=\s+(?:on|by|before|with|and|which|that|in|to|asap)\b|[.,;:!?\n]|$)/i);
    if (m) addPhrase("purpose", m.index!, m.index! + m[0].length);
  }
  for (const m of request.matchAll(/\b(?:mere|mera|meri|hamare|hamara|hamari|apne)\s+[^.,;!?\n]{2,50}?\s+ke\s+liye\b/gi)) addPhrase("purpose", m.index, m.index + m[0].length);
  for (const m of request.matchAll(re("\\b(?:goal|aim|purpose|target audience|audience) (?:is|are|will be)\\b"))) addClause("purpose", m.index, m.index + m[0].length);

  // Vague words that are not already part of a point above
  for (const h of [...findWords(request, VAGUE_RE), ...findWords(request, LOOSE_RE), ...findWords(request, APPROX_RE)].sort((a, b) => a.start - b.start)) {
    if (free(h.start, h.end)) add("wording", h.start, h.end);
  }
  return found.map(({ topic, text, quote }) => ({ topic, text, quote }));
}

/** Design and media jobs do not need the questions that only make sense for websites and apps. */
export function projectKind(request: string): "software" | "design" {
  const has = (s: string) => new RegExp(`\\b(?:${s})s?\\b`, "i").test(request);
  return has("logo|brochure|poster|flyer|banner|video|menu card|business card|presentation|brand(?:ing)? kit") && !has("web\\s?site|landing page|app|store|portal|platform|dashboard|software|blog") ? "design" : "software";
}

export const looksLikeProject = (request: string) =>
  new RegExp(`\\b(?:${THING}|${FEATURES}|design|build|develop|create|redesign|logo|write|edit|project|page)\\b`, "i").test(request);
