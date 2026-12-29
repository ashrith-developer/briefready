"use client";
import type { Guesses } from "@/lib/types";

interface Props { request: string; kind: "software" | "design"; guesses: Guesses; setGuesses: (g: Guesses) => void; waiting: boolean; onDone: () => void; onSkip: () => void }

export function GuessScreen({ request, kind, guesses: g, setGuesses, waiting, onDone, onSkip }: Props) {
  const set = <K extends keyof Guesses>(k: K, v: Guesses[K] | undefined) => {
    const next = { ...g };
    if (v === undefined) delete next[k]; else next[k] = v;
    setGuesses(next);
  };
  const num = (s: string, max: number) => { const n = Math.floor(Number(s)); return s && n > 0 ? Math.min(n, max) : undefined; };
  const choice = <K extends "text" | "done">(k: K, legend: string, options: [NonNullable<Guesses[K]>, string][]) => (
    <fieldset><legend>{legend}</legend><div className="choices">
      {options.map(([v, label]) => <label key={v}><input type="radio" name={k} checked={g[k] === v} onChange={() => set(k, v)} /><span>{label}</span></label>)}
      <label><input type="radio" name={k} checked={g[k] === undefined} onChange={() => set(k, undefined)} /><span>No idea</span></label>
    </div></fieldset>
  );
  const count = Object.keys(g).length;
  return (
    <section className="guess">
      <div>
        <h1 tabIndex={-1}>What would you assume?</h1>
        <p className="lede">Answer from your gut, as if you had to give a price now. Next, you will see which answers the client really gave you.</p>
        <form onSubmit={(e) => { e.preventDefault(); onDone(); }}>
          {kind === "software" && <div className="row"><label htmlFor="g-pages">How many pages or screens?</label>
            <input id="g-pages" type="number" inputMode="numeric" min={1} max={500} value={g.pages ?? ""} onChange={(e) => set("pages", num(e.target.value, 500))} /></div>}
          <div className="row"><label htmlFor="g-date">When must it be ready?</label>
            <input id="g-date" type="date" value={g.deadline ?? ""} onChange={(e) => set("deadline", e.target.value || undefined)} /></div>
          <div className="row"><label htmlFor="g-budget">What is their budget, in ₹?</label>
            <input id="g-budget" type="number" inputMode="numeric" min={1} value={g.budget ?? ""} onChange={(e) => set("budget", num(e.target.value, 1e9))} /></div>
          {choice("text", "Who writes the text?", [["client", "The client"], ["me", "I will"]])}
          {choice("done", "When is the job finished?", [["live", "It is live or delivered"], ["approved", "The client approves it"], ["handover", "Everything is handed over"]])}
          <p className="note">Leave a box empty if you have no idea. That is a useful answer too.</p>
          <div className="actions">
            <button className="main" type="submit" disabled={waiting || !count}>{waiting ? "Checking the request…" : "Show me the review"}</button>
            <button className="link" type="button" disabled={waiting} onClick={onSkip}>Skip this step</button>
          </div>
          <p role="status" className="note">{waiting ? "This can take a few seconds." : ""}</p>
        </form>
      </div>
      <aside role="region" aria-label="Client’s message" tabIndex={0}><h2>Client’s message</h2><p className="client">{request}</p></aside>
    </section>
  );
}
