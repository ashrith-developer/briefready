import type { TopicId } from "./types";

/** The ten decisions every project needs. Lower priority number = asked sooner. */
export interface Topic { id: TopicId; label: string; field: string; priority: number; why: string; question: string }

export const TOPICS: Topic[] = [
  { id: "deadline", label: "Deadline", field: "Deadline", priority: 1, why: "You cannot plan or accept the work without a date.", question: "What exact date must this be ready?" },
  { id: "deliverables", label: "What will be delivered", field: "Deliverables", priority: 2, why: "The size of the job sets the price.", question: "What exactly should be delivered, and how many pages or screens?" },
  { id: "budget", label: "Budget", field: "Budget", priority: 3, why: "It shows which options are realistic.", question: "What budget do you have in mind for this?" },
  { id: "content", label: "Text and images", field: "Text and images", priority: 4, why: "Missing content is work that somebody has to do.", question: "Who will provide the text and images?" },
  { id: "features", label: "What it must do", field: "Features", priority: 5, why: "Features take the most time to build.", question: "What must people be able to do with it?" },
  { id: "purpose", label: "Purpose and audience", field: "Purpose", priority: 6, why: "It decides what matters most in the design.", question: "Who is this for, and what should it achieve for you?" },
  { id: "done", label: "Definition of done", field: "Done when", priority: 7, why: "Without it, the work has no clear end.", question: "What needs to be true for you to call this finished?" },
  { id: "approval", label: "Approval", field: "Approved by", priority: 8, why: "One person should have the final say.", question: "Who gives the final approval, and how many rounds of changes do you expect?" },
  { id: "technical", label: "Technical needs", field: "Technical needs", priority: 9, why: "It affects which tools can be used.", question: "Do you already have a domain, hosting or a system this must work with?" },
  { id: "ownership", label: "Ownership", field: "Ownership", priority: 10, why: "It avoids problems at handover.", question: "Whose name will the accounts be in, and do you need the source files?" },
];
export const topic = (id: TopicId) => TOPICS.find((t) => t.id === id);
