import { NextResponse } from "next/server";
import { z } from "zod";
import { aiKey, suggest } from "@/lib/ai";
import { checkInput, MAX_CHARS } from "@/lib/analyze";

export const maxDuration = 30;

const body = z.object({ request: z.string().max(MAX_CHARS) });

/** Light limit per visitor. It is kept in memory, so it is best effort. The spending cap on the key is the real limit. */
const hits = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now(), recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(ip, recent);
  return recent.length > 20;
}

/** Returns AI suggestions only. The evidence gate runs in the browser on every change. */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || checkInput(parsed.data.request)) return NextResponse.json({ error: "bad-input" }, { status: 400 });
  if (!aiKey()) return NextResponse.json({ error: "ai-off" }, { status: 503 });
  if (tooMany(req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local")) return NextResponse.json({ error: "busy" }, { status: 429 });
  try {
    return NextResponse.json({ points: await suggest(parsed.data.request) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "ai-failed" }, { status: 502 });
  }
}
