"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { analyze, checkInput, isEmptyReview, MAX_CHARS } from "@/lib/analyze";
import { projectKind } from "@/lib/rules";
import { EXAMPLES } from "@/lib/samples";
import type { Candidate, Guesses } from "@/lib/types";
import { GuessScreen } from "./GuessScreen";
import { ReviewScreen, type Edits, NO_EDITS } from "./ReviewScreen";

type Step = "paste" | "guess" | "review";
export type Source = "ai" | "private" | "off" | "failed";
interface Saved { v: 1; step: Step; request: string; guesses: Guesses; ai: Candidate[] | null; source: Source; edits: Edits }

const KEY = "briefready";
const PROBLEM = {
  empty: "Paste the client’s message first.",
  short: "This is too short to check. Paste the client’s full message.",
  long: `This is over ${MAX_CHARS.toLocaleString("en-IN")} characters. Paste only the part about the project.`,
};

export function Workspace({ aiOn }: { aiOn: boolean }) {
  const [step, setStep] = useState<Step>("paste");
  const [request, setRequest] = useState("");
  const [guesses, setGuesses] = useState<Guesses>({});
  const [ai, setAi] = useState<Candidate[] | null>(null);
  const [source, setSource] = useState<Source>("off");
  const [edits, setEdits] = useState<Edits>(NO_EDITS);
  const [keepHere, setKeepHere] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [wantReview, setWantReview] = useState(false);
  const run = useRef(0);
  const top = useRef<HTMLDivElement>(null);

  // Restore the last draft. Storage can be blocked, so failures are ignored.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
      if (s?.v === 1) {
        setRequest(s.request); setGuesses(s.guesses); setAi(s.ai); setSource(s.source); setEdits({ ...NO_EDITS, ...s.edits });
        setStep(s.step);
      }
    } catch { /* start fresh */ }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready || loading) return;
    try {
      if (!request) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify({ v: 1, step, request, guesses, ai, source, edits } satisfies Saved));
    } catch { /* drafts are a convenience only */ }
  }, [ready, loading, step, request, guesses, ai, source, edits]);

  const go = useCallback((s: Step) => {
    setStep(s);
    requestAnimationFrame(() => { window.scrollTo(0, 0); top.current?.querySelector<HTMLElement>("h1")?.focus(); });
  }, []);

  const fetchAi = useCallback(async (text: string) => {
    const mine = ++run.current;
    setLoading(true);
    try {
      const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: text }), signal: AbortSignal.timeout(26_000) });
      const data = await res.json();
      if (mine !== run.current) return;
      if (!res.ok || !Array.isArray(data.points)) throw new Error();
      setAi(data.points); setSource("ai");
    } catch {
      if (mine !== run.current) return;
      setAi(null); setSource("failed");
    }
    setLoading(false);
  }, []);

  function start() {
    const p = checkInput(request);
    if (p) return setError(PROBLEM[p]);
    if (isEmptyReview(analyze(request, null))) return setError("I found no project details in this message. Paste the message where the client describes the work.");
    setError(""); setGuesses({}); setEdits(NO_EDITS); setAi(null); setWantReview(false);
    if (aiOn && !keepHere) void fetchAi(request);
    else { run.current++; setLoading(false); setSource(keepHere ? "private" : "off"); }
    go("guess");
  }
  function clearAll() {
    run.current++;
    setRequest(""); setGuesses({}); setAi(null); setEdits(NO_EDITS); setError(""); setLoading(false); setWantReview(false);
    try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
    go("paste");
  }

  // The user can finish guessing before the AI does
  useEffect(() => { if (wantReview && !loading) { setWantReview(false); go("review"); } }, [wantReview, loading, go]);

  const review = useMemo(() => (step === "paste" ? null : analyze(request, ai)), [step, request, ai]);

  return (
    <div ref={top}>
      <header className="top">
        <span className="brand">BriefReady</span>
        {step !== "paste" && <nav aria-label="Actions">
          <button className="link" onClick={() => go("paste")}>Edit message</button>
          <button className="link" onClick={clearAll}>Clear all</button>
        </nav>}
      </header>
      <main>
        {step === "paste" && <section className="paste">
          <h1 tabIndex={-1}>See your guesses before you price them</h1>
          <p className="lede">Paste a client’s message. You will see what they really said, what is still open, and what to ask them.</p>
          <label htmlFor="req">Client’s message</label>
          <textarea id="req" className="client" rows={9} value={request} maxLength={MAX_CHARS + 2000} aria-invalid={Boolean(error)} aria-describedby="req-note req-error"
            placeholder="Paste the message exactly as the client sent it" onChange={(e) => { setRequest(e.target.value); if (error) setError(""); }} />
          <p id="req-error" className="error" role="alert">{error}</p>
          <p id="req-note" className="note">
            {aiOn && !keepHere ? "This text is sent to Google’s Gemini AI, and Google may use it to improve its products. Remove phone numbers, passwords and other private details first. " : "This text stays in your browser. "}
            Nothing is saved on our server.
          </p>
          {aiOn && <label className="check"><input type="checkbox" checked={keepHere} onChange={(e) => setKeepHere(e.target.checked)} /> Keep it on this device and check it without AI</label>}
          <button className="main" onClick={start}>Read this request</button>
          <div className="examples"><span>No message to hand? Try one:</span>
            {EXAMPLES.map((x) => <button key={x.label} className="link" onClick={() => { setRequest(x.text); setError(""); }}>{x.label}</button>)}
          </div>
        </section>}

        {step === "guess" && <GuessScreen request={request} kind={projectKind(request)} guesses={guesses} setGuesses={setGuesses} waiting={wantReview} onDone={() => setWantReview(true)} onSkip={() => { setGuesses({}); setWantReview(true); }} />}

        {step === "review" && review && <ReviewScreen base={review} guesses={guesses} source={source} edits={edits} setEdits={setEdits} retrying={loading}
          onRetry={() => void fetchAi(request)} />}
      </main>
      <footer className="foot">BriefReady never contacts your client. You check the result, then you send it.</footer>
    </div>
  );
}
