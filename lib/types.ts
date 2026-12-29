export type TopicId =
  | "purpose" | "deliverables" | "features" | "content" | "deadline"
  | "budget" | "ownership" | "technical" | "approval" | "done" | "wording";

export type Status = "confirmed" | "unclear";

/** What the AI (or the rules engine) proposes. It has no status, because only the gate decides that. */
export interface Candidate { topic: TopicId; text: string; quote: string }

export interface Point {
  id: string;
  topic: TopicId;
  text: string;
  /** Exact slice of the original request, start..end. */
  quote: string;
  start: number;
  end: number;
  status: Status;
  excluded: boolean;
  reason?: string;
  source: "ai" | "rules";
}

export interface Missing { id: string; topic: TopicId; label: string; why: string; question: string }

export interface Rejected { text: string; quote: string; reason: string }

export interface Review {
  request: string;
  mode: "ai" | "rules";
  points: Point[];
  missing: Missing[];
  rejected: Rejected[];
}

export interface Guesses {
  pages?: number;
  deadline?: string; // yyyy-mm-dd
  text?: "client" | "me";
  budget?: number;
  done?: "live" | "approved" | "handover";
}
export type GuessKey = keyof Guesses;
export type GuessVerdict = "said" | "different" | "guess";
export interface GuessResult { key: GuessKey; label: string; guess: string; verdict: GuessVerdict; quote?: string; vague?: boolean }

export interface Question { id: string; text: string; why: string; fromGuess: boolean }
