import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { DEFAULT_AGENT_SETTINGS, googleAccounts, type AgentSettings } from "@/db/schema-agent";

/**
 * Google Calendar for the Day agent: OAuth (offline access, refresh token kept encrypted),
 * and a small Calendar v3 client. All wall-clock times are Nairobi (UTC+3, no daylight saving).
 */

export const TZ = "Africa/Nairobi";
export const OFFSET = "+03:00";
const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.readonly"];

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function redirectUri(origin: string) {
  return process.env.GOOGLE_REDIRECT_URI || `${origin}/api/google/callback`;
}

export function authUrl(state: string, redirect: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirect,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

// ---- encryption of the refresh token -------------------------------------------------
const key = () => createHash("sha256").update(process.env.TOKEN_ENCRYPTION_KEY || process.env.GOOGLE_CLIENT_SECRET || "growth-os").digest();
export function seal(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}
export function open(sealed: string) {
  const [iv, tag, enc] = sealed.split(".").map((s) => Buffer.from(s, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

// ---- tokens --------------------------------------------------------------------------
type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; scope?: string; id_token?: string; error?: string; error_description?: string };

async function tokenCall(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...body }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json()) as TokenResponse;
  if (!res.ok || json.error) throw new Error(json.error_description || json.error || `Google token error ${res.status}`);
  return json;
}

export async function exchangeCode(code: string, redirect: string) {
  const t = await tokenCall({ code, grant_type: "authorization_code", redirect_uri: redirect });
  let email = "";
  if (t.id_token) {
    try { email = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString("utf8")).email ?? ""; } catch { /* ignore */ }
  }
  return { ...t, email };
}

export type Account = typeof googleAccounts.$inferSelect;

export async function getAccount(userId: string): Promise<Account | null | "missing"> {
  try {
    const [a] = await db.select().from(googleAccounts).where(eq(googleAccounts.userId, userId));
    return a ?? null;
  } catch {
    return "missing"; // table not created yet
  }
}

export const settingsOf = (a: Account | null): AgentSettings => ({ ...DEFAULT_AGENT_SETTINGS, ...(a?.settings ?? {}) });

async function accessToken(a: Account): Promise<string> {
  if (a.accessToken && a.expiresAt && a.expiresAt.getTime() > Date.now() + 60_000) return a.accessToken;
  const t = await tokenCall({ refresh_token: open(a.refreshTokenEnc), grant_type: "refresh_token" });
  const expiresAt = new Date(Date.now() + (t.expires_in - 30) * 1000);
  await db.update(googleAccounts).set({ accessToken: t.access_token, expiresAt }).where(eq(googleAccounts.userId, a.userId));
  a.accessToken = t.access_token;
  a.expiresAt = expiresAt;
  return t.access_token;
}

async function api<T>(a: Account, path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken(a);
  const res = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: { message?: string } }).error?.message || `Google Calendar error ${res.status}`);
  return json as T;
}

// ---- events ---------------------------------------------------------------------------
export type CalEvent = {
  id: string;
  title: string;
  start: number; // ms
  end: number;
  allDay: boolean;
  day: string; // Nairobi date of the start
  location?: string;
  link?: string;
  mine?: string; // "deep" | "todo" | "habit" | "training" when Growth OS made it
  todoId?: string;
};

type GEvent = {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> };
};

export const nairobiDay = (ms: number) => new Date(ms + 3 * 3600_000).toISOString().slice(0, 10);
export const at = (day: string, hhmm: string) => Date.parse(`${day}T${hhmm}:00${OFFSET}`);
export const hhmm = (ms: number) => new Date(ms + 3 * 3600_000).toISOString().slice(11, 16);
export const iso = (ms: number) => new Date(ms).toISOString();

function normalize(e: GEvent): CalEvent | null {
  if (e.status === "cancelled" || !e.start) return null;
  const allDay = !e.start.dateTime;
  const start = allDay ? at(e.start.date!, "00:00") : Date.parse(e.start.dateTime!);
  const end = allDay ? at(e.end?.date ?? e.start.date!, "00:00") : Date.parse(e.end?.dateTime ?? e.start.dateTime!);
  const p = e.extendedProperties?.private ?? {};
  return { id: e.id, title: e.summary || "(no title)", start, end, allDay, day: nairobiDay(start), location: e.location, link: e.htmlLink, mine: p.growthos || undefined, todoId: p.todoId || undefined };
}

export async function listEvents(a: Account, fromMs: number, toMs: number): Promise<CalEvent[]> {
  const q = new URLSearchParams({ timeMin: iso(fromMs), timeMax: iso(toMs), singleEvents: "true", orderBy: "startTime", maxResults: "250", timeZone: TZ });
  const r = await api<{ items?: GEvent[] }>(a, `/calendars/${encodeURIComponent(a.calendarId)}/events?${q}`);
  return (r.items ?? []).map(normalize).filter((x): x is CalEvent => !!x);
}

export async function createEvent(a: Account, ev: { title: string; start: number; end: number; description?: string; kind?: string; todoId?: string }) {
  const body = {
    summary: ev.title,
    description: ev.description ?? "Planned with Growth OS",
    start: { dateTime: iso(ev.start), timeZone: TZ },
    end: { dateTime: iso(ev.end), timeZone: TZ },
    colorId: ev.kind === "deep" ? "9" : ev.kind === "habit" ? "10" : ev.kind === "todo" ? "5" : ev.kind === "training" ? "11" : undefined,
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 5 }] },
    extendedProperties: { private: { growthos: ev.kind ?? "event", ...(ev.todoId ? { todoId: ev.todoId } : {}) } },
  };
  const r = await api<GEvent>(a, `/calendars/${encodeURIComponent(a.calendarId)}/events`, { method: "POST", body: JSON.stringify(body) });
  return normalize(r)!;
}

export async function moveEvent(a: Account, id: string, start: number, end: number) {
  const r = await api<GEvent>(a, `/calendars/${encodeURIComponent(a.calendarId)}/events/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ start: { dateTime: iso(start), timeZone: TZ }, end: { dateTime: iso(end), timeZone: TZ } }),
  });
  return normalize(r)!;
}

export async function deleteEvent(a: Account, id: string) {
  await api<void>(a, `/calendars/${encodeURIComponent(a.calendarId)}/events/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function listCalendars(a: Account) {
  const r = await api<{ items?: { id: string; summary: string; primary?: boolean; accessRole: string }[] }>(a, "/users/me/calendarList?minAccessRole=writer");
  return (r.items ?? []).map((c) => ({ id: c.primary ? "primary" : c.id, name: c.summary, primary: !!c.primary }));
}

export async function revoke(a: Account) {
  try {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(open(a.refreshTokenEnc))}`, { method: "POST", signal: AbortSignal.timeout(8000) });
  } catch { /* best effort */ }
}
