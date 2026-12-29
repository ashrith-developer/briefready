"use client";
import { useId, useMemo, useRef, useState } from "react";
import { findMissing, unsorted } from "@/lib/analyze";
import { briefText, buildChecklist, buildFields, buildQuestions, questionsText } from "@/lib/brief";
import { checkGuesses } from "@/lib/guess";
import { projectKind } from "@/lib/rules";
import { topic } from "@/lib/topics";
import type { Guesses, GuessResult, Point, Review } from "@/lib/types";
import type { Source } from "./Workspace";

export interface Edits {
  removed: string[];
  fields: Record<string, string>;
  items: Record<string, string>; itemsGone: string[]; itemsAdded: { id: string; text: string }[]; itemsDone: string[];
  questions: Record<string, string>; questionsGone: string[]; questionsAdded: { id: string; text: string }[];
}
export const NO_EDITS: Edits = { removed: [], fields: {}, items: {}, itemsGone: [], itemsAdded: [], itemsDone: [], questions: {}, questionsGone: [], questionsAdded: [] };

interface Props { base: Review; guesses: Guesses; source: Source; edits: Edits; setEdits: (f: (e: Edits) => Edits) => void; retrying: boolean; onRetry: () => void }

const NOTE: Record<Source, string> = {
  ai: "Read by Gemini AI, then checked against the client’s words by code.",
  private: "Checked on this device without AI. Read the message yourself for anything it missed.",
  off: "Checked by rules, without AI. Read the message yourself for anything it missed.",
  failed: "The AI did not answer, so this was checked by rules only. Read the message yourself for anything it missed.",
};
const VERDICT = { said: "The client said this", different: "The client said something else", guess: "This is your guess" } as const;

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older browsers */ }
  const t = document.createElement("textarea");
  t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
  document.body.append(t); t.select();
  const ok = document.execCommand("copy"); t.remove();
  return ok;
}

export function ReviewScreen({ base, guesses, source, edits, setEdits, retrying, onRetry }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<"review" | "request" | "brief">("review");
  const [said, setSaid] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const patch = (p: Partial<Edits>) => setEdits((e) => ({ ...e, ...p }));

  const review = useMemo<Review>(() => {
    const points = base.points.filter((p) => !edits.removed.includes(p.id));
    return edits.removed.length ? { ...base, points, missing: findMissing(points, projectKind(base.request)) } : base;
  }, [base, edits.removed]);
  const results = useMemo(() => checkGuesses(guesses, review), [guesses, review]);
  const fields = useMemo(() => buildFields(review), [review]).map((f) => ({ ...f, value: edits.fields[f.id] ?? f.value }));
  const checklist = [...useMemo(() => buildChecklist(review), [review]).filter((i) => !edits.itemsGone.includes(i.id)), ...edits.itemsAdded].map((i) => ({ ...i, text: edits.items[i.id] ?? i.text }));
  const questions = [...useMemo(() => buildQuestions(review, results), [review, results]).filter((q) => !edits.questionsGone.includes(q.id)),
    ...edits.questionsAdded.map((q) => ({ ...q, why: "", fromGuess: false }))].map((q) => ({ ...q, text: edits.questions[q.id] ?? q.text }));

  const sure = review.points.filter((p) => p.status === "confirmed"), open = review.points.filter((p) => p.status === "unclear");
  const left = useMemo(() => unsorted(base), [base]);
  const unsupported = results.filter((r) => r.verdict !== "said").length;

  async function copy(text: string, what: string) {
    const ok = await copyText(text);
    setSaid(""); requestAnimationFrame(() => setSaid(ok ? `${what} copied` : "Copying is blocked in this browser. Select the text and copy it by hand."));
  }
  const brief = () => briefText(fields, checklist.filter((i) => i.text.trim()), new Set(edits.itemsDone), new Set(Object.keys(edits.fields)));
  const asks = questions.filter((q) => q.text.trim());

  function pick(id: string, from: "request" | "review") {
    setPicked(id);
    if (from === "request") setTab("review");
    requestAnimationFrame(() => panel.current?.querySelector(`[data-${from === "request" ? "point" : "mark"}="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" }));
  }

  const row = (p: Point) => (
    <li key={p.id} data-point={p.id} className={`pt ${p.status} ${picked === p.id ? "on" : ""}`}>
      <button className="pick" aria-pressed={picked === p.id} onClick={() => pick(p.id, "review")}>
        <b>{p.excluded ? "Not included: " : p.topic === "wording" ? "" : `${topic(p.topic)!.label}: `}{p.text}</b>
        {p.text.toLowerCase() !== p.quote.toLowerCase() && <q>{p.quote}</q>}
        {p.reason && <small>{p.reason}</small>}
      </button>
      <button className="x" aria-label={`Remove “${p.text}” from the review`} onClick={() => patch({ removed: [...edits.removed, p.id] })}>Remove</button>
    </li>
  );

  return (
    <section className="review" ref={panel}>
      <h1 tabIndex={-1}>{headline(results.length, unsupported)}</h1>
      <p className="sum">
        <span className="c">{sure.length} confirmed</span> <span className="u">{open.length} unclear</span> <span className="m">{review.missing.length} missing</span>
        <span className="how">{NOTE[source]}{source === "failed" && <> <button className="link" disabled={retrying} onClick={onRetry}>{retrying ? "Trying…" : "Try the AI again"}</button></>}</span>
      </p>
      {results.length > 0 && <GuessTable results={results} />}

      <div className="tabs" role="group" aria-label="Choose a view">
        {([["review", "Review"], ["request", "Message"], ["brief", "Brief and questions"]] as const).map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <div className="cols" data-tab={tab}>
        <div className="col request"><h2>Client’s message</h2><Marked review={review} picked={picked} onPick={(id) => pick(id, "request")} />
          <p className="note">Click a marked phrase to see how it was labelled.</p></div>

        <div className="col points">
          <h2 className="c">Confirmed</h2>
          {sure.length ? <ul>{sure.map(row)}</ul> : <p className="note">Nothing is settled yet.</p>}
          <h2 className="u">Unclear</h2>
          {open.length ? <ul>{open.map(row)}</ul> : <p className="note">No vague or optional wording found.</p>}
          <h2 className="m">Missing</h2>
          {review.missing.length ? <ul>{review.missing.map((m) => <li key={m.id} className="pt missing"><div className="pick"><b>{m.label}</b><small>{m.why}</small></div></li>)}</ul> : <p className="note">All ten topics are covered.</p>}
          {left.length > 0 && <><h2>Not sorted</h2><p className="note">These sentences were not used. Check if they matter.</p>
            <ul>{left.map((t, i) => <li key={i} className="pt left"><q className="pick">{t}</q></li>)}</ul></>}
          {edits.removed.length > 0 && <button className="link" onClick={() => patch({ removed: [] })}>Bring back {edits.removed.length} removed {edits.removed.length === 1 ? "point" : "points"}</button>}
          {review.rejected.length > 0 && <details><summary>{review.rejected.length} AI {review.rejected.length === 1 ? "suggestion was" : "suggestions were"} blocked</summary>
            <ul>{review.rejected.map((r, i) => <li key={i}>{r.text}<small>{r.reason}</small></li>)}</ul></details>}
        </div>

        <div className="col out">
          <div className="head"><h2>Questions for the client</h2><button className="main small" disabled={!asks.length} onClick={() => copy(questionsText(asks), "Questions")}>Copy questions</button></div>
          <ol className="edit">{questions.map((q, i) => <li key={q.id}>
            <Grow label={`Question ${i + 1}`} value={q.text} onChange={(v) => patch({ questions: { ...edits.questions, [q.id]: v } })} />
            {q.fromGuess && <small className="u">You were guessing this</small>}
            <button className="x" aria-label={`Delete question ${i + 1}`} onClick={() => patch(edits.questionsAdded.some((a) => a.id === q.id) ? { questionsAdded: edits.questionsAdded.filter((a) => a.id !== q.id) } : { questionsGone: [...edits.questionsGone, q.id] })}>Delete</button>
          </li>)}</ol>
          <button className="link" onClick={() => patch({ questionsAdded: [...edits.questionsAdded, { id: `q${Date.now()}`, text: "" }] })}>Add a question</button>

          <div className="head"><h2>Draft brief</h2><button className="main small" onClick={() => copy(brief(), "Brief")}>Copy brief</button></div>
          <p className="note">Filled from confirmed points only. You can edit every box.</p>
          {fields.map((f) => <div className="field" key={f.id}>
            <Grow label={f.label} visible value={f.value} onChange={(v) => patch({ fields: { ...edits.fields, [f.id]: v } })} />
            {f.id in edits.fields && <small>Edited by you. <button className="link" onClick={() => { const { [f.id]: _gone, ...rest } = edits.fields; patch({ fields: rest }); }}>Undo<span className="sr"> edits to {f.label}</span></button></small>}
          </div>)}

          <h2>Deliverables checklist</h2>
          {!checklist.length && <p className="note">Nothing is confirmed yet, so the list is empty.</p>}
          <ul className="edit list">{checklist.map((i, n) => <li key={i.id}>
            <input type="checkbox" aria-label={`Done: ${i.text}`} checked={edits.itemsDone.includes(i.id)} onChange={(e) => patch({ itemsDone: e.target.checked ? [...edits.itemsDone, i.id] : edits.itemsDone.filter((x) => x !== i.id) })} />
            <Grow label={`Checklist item ${n + 1}`} value={i.text} onChange={(v) => patch({ items: { ...edits.items, [i.id]: v } })} />
            <button className="x" aria-label={`Delete checklist item ${n + 1}`} onClick={() => patch(edits.itemsAdded.some((a) => a.id === i.id) ? { itemsAdded: edits.itemsAdded.filter((a) => a.id !== i.id) } : { itemsGone: [...edits.itemsGone, i.id] })}>Delete</button>
          </li>)}</ul>
          <button className="link" onClick={() => patch({ itemsAdded: [...edits.itemsAdded, { id: `i${Date.now()}`, text: "" }] })}>Add an item</button>
        </div>
      </div>
      <p className={`toast ${said ? "show" : ""}`} role="status">{said}</p>
    </section>
  );
}

function headline(total: number, unsupported: number): string {
  if (!total) return "Here is what the client really said";
  if (total === 1) return unsupported ? "The client did not back up your guess" : "The client backed up your guess";
  if (!unsupported) return `The client backed up all ${total} of your guesses`;
  return `The client did not back up ${unsupported} of your ${total} guesses`;
}

function GuessTable({ results }: { results: GuessResult[] }) {
  return (
    <table className="guesses"><caption className="sr">Your guesses compared with the client’s message</caption>
      <thead><tr><th scope="col">Topic</th><th scope="col">You assumed</th><th scope="col">The client wrote</th><th scope="col">Result</th></tr></thead>
      <tbody>{results.map((r) => <tr key={r.key}>
        <th scope="row">{r.label}</th><td data-label="You assumed">{r.guess}</td>
        <td data-label="The client wrote">{r.quote ? <q>{r.quote}</q> : <span className="none">Nothing about this</span>}</td>
        <td data-label="Result"><b className={r.verdict}>{VERDICT[r.verdict]}</b></td>
      </tr>)}</tbody></table>
  );
}

/** The original message, unchanged, with every quoted phrase marked. */
function Marked({ review, picked, onPick }: { review: Review; picked: string | null; onPick: (id: string) => void }) {
  const { request, points } = review;
  const cuts = [...new Set([0, request.length, ...points.flatMap((p) => [p.start, p.end])])].sort((a, b) => a - b);
  return <p className="client">{cuts.slice(0, -1).map((a, i) => {
    const b = cuts[i + 1], here = points.filter((p) => p.start <= a && p.end >= b).sort((x, y) => (x.end - x.start) - (y.end - y.start));
    const p = here.find((x) => x.id === picked) ?? here[0], t = request.slice(a, b);
    return p ? <mark key={a} data-mark={p.id} className={`${p.status} ${p.id === picked ? "on" : ""}`} role="button" tabIndex={0} aria-label={`${t}. ${p.status === "confirmed" ? "Confirmed" : "Unclear"}`}
      onClick={() => onPick(p.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(p.id); } }}>{t}</mark> : <span key={a}>{t}</span>;
  })}</p>;
}

/** A text box that is as tall as its content. */
function Grow({ label, value, onChange, visible }: { label: string; value: string; onChange: (v: string) => void; visible?: boolean }) {
  const id = useId();
  return <div className="grow"><label htmlFor={id} className={visible ? "" : "sr"}>{label}</label>
    <div data-v={`${value}\n`}><textarea id={id} rows={1} value={value} className={/^To be confirmed/.test(value) ? "tbc" : ""} onChange={(e) => onChange(e.target.value)} /></div></div>;
}
