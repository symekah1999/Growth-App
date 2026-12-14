import { NextResponse } from "next/server";
import { isWorkoutEvent, receiveWorkout, validSignature } from "@/lib/fitness";

export const dynamic = "force-dynamic";

/**
 * Webhook from Fitness OS. Public route (no session) — every request must carry a valid
 * HMAC signature made with GROWTH_OS_SECRET, the same value set in both apps.
 */
export async function POST(req: Request) {
  if (!process.env.GROWTH_OS_SECRET) return NextResponse.json({ error: "GROWTH_OS_SECRET is not set" }, { status: 503 });
  const raw = await req.text();
  if (raw.length > 64_000) return NextResponse.json({ error: "too large" }, { status: 413 });
  if (!validSignature(raw, req.headers.get("x-fitness-os-signature"))) return NextResponse.json({ error: "bad signature" }, { status: 401 });
  let body: { event?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const event = body.event as { type?: string } | undefined;
  if (event?.type === "test") return NextResponse.json({ ok: true, message: "Growth OS received the test event." });
  if (!isWorkoutEvent(event)) return NextResponse.json({ ok: true, ignored: event?.type ?? "unknown" });
  const result = await receiveWorkout(raw, event);
  return NextResponse.json({ ok: true, ...result });
}
