import Link from "next/link";
import { DupNotice } from "@/components/DupNotice";
import { desc, eq } from "drizzle-orm";
import { Check, ChevronLeft, ChevronRight, Flame, Lock, ShieldAlert } from "lucide-react";
import { db } from "@/db";
import { shadayuDays, shadayuEntries, shadayuProfile, shadayuWeeks } from "@/db/schema-shadayu";
import {
  AMENDMENT_RULES, BALANCE_CLAUSE, CENTRAL, CHAPTERS, COUNCIL, COUNSEL, COURTS, CREED, EMBLEM, EMERGENCY, FLOORS, LAWS, LIVING_NOTE, MOTTO, NAME_NOTE, NIGHTLY_QUESTION,
  OATH, ORDER_OF_AUTHORITY, PILLARS, PREAMBLE, PURPOSE, RED_LINES, REMINDERS, RIGHTS, RITE, RITE_NOTE, SUPREMACY, SUSPENSION, TRADITIONS_NOTE, seatForDay,
} from "@/db/seed-data/shadayu";
import { requireUser } from "@/lib/auth";
import { daysBetween, nairobiHour, nairobiToday, weekStartOf } from "@/lib/challenge";
import { addDaysISO, attempt, formatDate } from "@/lib/utils";
import { Folder, groupBy, monthLabel } from "@/components/Folders";
import { TabFooter, TabHub, TabNav, type HubTile, type TabItem } from "@/components/TabNav";
import { Carousel, SectionTitle, SlideDeck } from "@/components/Present";
import { Emblem } from "./Emblem";
import { Eyebrow, GhostButton, GoldButton, Panel, Quote, Saved, Title, field } from "./ui";
import { declareChapter, holdConvention, proposeAmendment, saveDecision, saveEmergency, saveNight, saveWeek, setEntryStatus, signOath } from "./actions";

export const dynamic = "force-dynamic";

type Day = typeof shadayuDays.$inferSelect;
type Week = typeof shadayuWeeks.$inferSelect;
type Entry = typeof shadayuEntries.$inferSelect;
type Profile = typeof shadayuProfile.$inferSelect;

const TABS: Omit<TabItem, "href">[] = [
  { key: "hub", label: "Overview", icon: "hub", group: "SHADAYU", hint: "Every part of SHADAYU at a glance, with what needs you today." },
  { key: "seal", label: "The Seal", icon: "shield", group: "SHADAYU", hint: "The emblem, the motto, the purpose and what the Council asks of you today." },
  { key: "rite", label: "Daily Rite", icon: "flame", group: "Live it", hint: "Tonight's Nightly Tribunal: the seven practices, the one question, a win, a lesson and a correction." },
  { key: "council", label: "Weekly Council", icon: "scorecard", group: "Live it", hint: "Sunday: score the Seven Pillars 1 to 5. Anything below its floor gets one concrete action." },
  { key: "council7", label: "Council of Seven", icon: "users", group: "Live it", hint: "The seven seats and their questions. Convene them before any major decision." },
  { key: "emergency", label: "Emergency", icon: "lifebuoy", group: "Live it", hint: "When fire comes: the six-step protocol, the floors, and what may never be suspended." },
  { key: "laws", label: "Laws & lines", icon: "scale", group: "The code", hint: "The Ten Laws, the Rights of the Spirit, the Red Lines and the order of authority." },
  { key: "chapters", label: "Chapters", icon: "mountain", group: "The code", hint: "The five chapters of the journey. Declare the one you are in; advance by evidence, not age." },
  { key: "constitution", label: "Constitution", icon: "plan", group: "The code", hint: "The whole Constitution to read, the Oath to sign and the amendment record." },
];

const ANSWER: Record<string, { label: string; cls: string }> = {
  yes: { label: "Yes", cls: "bg-emerald-500/15 text-emerald-300" },
  partly: { label: "Partly", cls: "bg-amber-500/15 text-amber-300" },
  no: { label: "Not today", cls: "bg-rose-500/15 text-rose-300" },
};

export default async function ShadayuPage({ searchParams }: { searchParams: Promise<{ tab?: string; saved?: string; w?: string; signed?: string; convened?: string; cooling?: string; seat?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = nairobiToday();
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "hub";
  const nav: TabItem[] = TABS.map((t) => ({ ...t, href: `/shadayu?tab=${t.key}` }));
  const saved = sp.saved === "1";

  const [days, weeks, entries, profileRows] = await Promise.all([
    attempt(db.select().from(shadayuDays).where(eq(shadayuDays.userId, user.id)).orderBy(desc(shadayuDays.day)), null as Day[] | null),
    attempt(db.select().from(shadayuWeeks).where(eq(shadayuWeeks.userId, user.id)).orderBy(desc(shadayuWeeks.weekStart)), null as Week[] | null),
    attempt(db.select().from(shadayuEntries).where(eq(shadayuEntries.userId, user.id)).orderBy(desc(shadayuEntries.createdAt)), null as Entry[] | null),
    attempt(db.select().from(shadayuProfile).where(eq(shadayuProfile.userId, user.id)), null as Profile[] | null),
  ]);
  const ready = !!days && !!weeks && !!entries && !!profileRows;
  const profile = profileRows?.[0] ?? null;
  const chapter = CHAPTERS.find((c) => c.key === profile?.chapter) ?? CHAPTERS[0];
  const seat = seatForDay(today);
  const tonight = days?.find((d) => d.day === today) ?? null;
  const thisWeek = weekStartOf(today);

  const setup = !ready && (
    <Panel className="mb-4 !border-amber-700/50">
      <p className="text-sm font-semibold text-amber-200">One-time setup to save your Rite, Councils and records</p>
      <p className="mt-1 text-sm text-neutral-300">Run <code className="rounded bg-neutral-800 px-1">drizzle/manual/shadayu.sql</code> in the Neon SQL editor, then refresh. Everything can be read already.</p>
    </Panel>
  );

  // Streak of nights the Tribunal was held, ending tonight or last night.
  const held = new Set((days ?? []).map((d) => d.day));
  let streak = 0;
  for (let d = held.has(today) ? today : addDaysISO(today, -1); held.has(d); d = addDaysISO(d, -1)) streak++;

  return (
    <div className="mx-auto max-w-4xl">
      <DupNotice userId={user.id} sections={["shadayu"]} back="/shadayu" />
      {tab === "hub" || tab === "seal" ? (
      <header className="relative mb-4 overflow-hidden rounded-2xl border border-[#D4A548]/40 bg-[radial-gradient(ellipse_at_50%_0%,#2A1C14,#0E0F13_70%)] px-5 py-6 text-center sm:py-8">
          <Emblem className="mx-auto h-40 w-auto sm:h-52" />
          <h1 className="mt-3 font-serif text-3xl font-black tracking-[0.35em] text-[#E9C46A] sm:text-4xl">SHADAYU</h1>
          <p className="mt-1 font-serif text-xs tracking-[0.3em] text-[#E0622A] sm:text-sm">THE UNCONQUERABLE SPIRIT</p>
          <p className="mx-auto mt-3 max-w-md text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C9C3B6]">{MOTTO.join(" ")}</p>
        </header>
      ) : (
        <SectionTitle title="SHADAYU" meta={`${chapter.n}. ${chapter.name}`} href="/shadayu" />
      )}

      <TabNav tabs={nav} active={tab} />
      {setup}

      {tab === "hub" && (() => {
        const thisWeekRow = weeks?.find((w) => w.weekStart === thisWeek);
        const openEm = (entries ?? []).filter((e) => e.kind === "emergency" && e.status === "open").length;
        const decisions = (entries ?? []).filter((e) => e.kind === "decision").length;
        const st: Record<string, Pick<HubTile, "status" | "tone">> = {
          seal: { status: `${seat.name} presides: ${seat.question}`, tone: "idle" },
          rite: { status: tonight?.answer ? `Tribunal held ✓ · ${streak}-night streak` : `Tonight's Tribunal · ${streak}-night streak`, tone: tonight?.answer ? "done" : nairobiHour() >= 18 ? "alert" : "todo" },
          council: { status: thisWeekRow ? "This week scored ✓" : "Score the Seven Pillars this week", tone: thisWeekRow ? "done" : new Date(today + "T00:00:00Z").getUTCDay() === 0 ? "alert" : "idle" },
          council7: { status: `${decisions} decision${decisions === 1 ? "" : "s"} put to the Council`, tone: "idle" },
          emergency: { status: openEm ? `${openEm} open · hold the floors` : "Protocol ready when fire comes", tone: openEm ? "alert" : "idle" },
          laws: { status: "10 laws · 7 rights · 5 red lines", tone: "idle" },
          chapters: { status: `${chapter.n}. ${chapter.name}: ${chapter.mandate}`, tone: "idle" },
          constitution: { status: profile?.oathSignedOn ? `Oath signed ${formatDate(profile.oathSignedOn, { day: "numeric", month: "short", year: "numeric" })}` : "The Oath is not yet signed", tone: profile?.oathSignedOn ? "done" : "todo" },
        };
        return <TabHub tiles={nav.filter((t) => t.key !== "hub").map((t) => ({ ...t, ...st[t.key], wide: t.key === "rite" }))} />;
      })()}

      {tab === "seal" && (
        <div className="space-y-4">
          <Panel className="text-center">
            <Eyebrow>Today the Council seat of {seat.name} presides</Eyebrow>
            <p className="mt-2 font-serif text-xl text-[#EDE6D6]">&ldquo;{seat.question}&rdquo;</p>
            <p className="mt-1 text-xs text-[#9C8F74]">{seat.virtue} · {seat.domain}</p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
              <Link href="/shadayu?tab=rite" className="rounded-lg border border-[#D4A548]/25 py-2.5 hover:bg-[#D4A548]/10">
                <p className="text-base font-semibold text-[#E9C46A]">{tonight?.answer ? "Held" : nairobiHour() >= 18 ? "Tonight" : "Later"}</p>
                <p className="text-[#9C8F74]">Nightly Tribunal</p>
              </Link>
              <Link href="/shadayu?tab=rite" className="rounded-lg border border-[#D4A548]/25 py-2.5 hover:bg-[#D4A548]/10">
                <p className="flex items-center justify-center gap-1 text-base font-semibold text-[#E9C46A]"><Flame size={14} className="text-[#E0622A]" />{streak}</p>
                <p className="text-[#9C8F74]">night streak</p>
              </Link>
              <Link href="/shadayu?tab=chapters" className="rounded-lg border border-[#D4A548]/25 py-2.5 hover:bg-[#D4A548]/10">
                <p className="text-base font-semibold text-[#E9C46A]">{chapter.n}</p>
                <p className="truncate px-1 text-[#9C8F74]">{chapter.name}</p>
              </Link>
            </div>
          </Panel>

          <Panel>
            <Title>Declaration of purpose</Title>
            <p className="font-serif text-lg leading-snug text-[#EDE6D6]">I exist to become {PURPOSE.charAt(0).toLowerCase() + PURPOSE.slice(1)}</p>
            <div className="mt-3"><Quote>{CREED}</Quote></div>
            <p className="mt-3 text-sm leading-relaxed text-neutral-300">{CENTRAL}</p>
            <p className="mt-2 text-xs leading-relaxed text-[#9C8F74]">{NAME_NOTE}</p>
          </Panel>

          <Panel>
            <Title sub="Article XIII: the official seal and what each part stands for.">The emblem</Title>
            <Carousel label="The emblem">
              {EMBLEM.map((e) => (
                <div key={e.name} className="rounded-lg border border-[#D4A548]/20 bg-[#0E0F13] p-3">
                  <p className="font-serif text-sm font-bold text-[#E9C46A]">{e.name}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#C9C3B6]">{e.text}</p>
                </div>
              ))}
            </Carousel>
          </Panel>

          <Panel>
            <Title>Three reminders</Title>
            <Carousel label="Three reminders">
              {REMINDERS.map((r) => <div key={r.name} className="rounded-lg border border-[#D4A548]/20 bg-[#0E0F13] p-3 text-sm leading-relaxed text-neutral-300"><p className="font-serif font-bold text-[#E9C46A]">{r.name}</p><p className="mt-1">{r.text}</p></div>)}
            </Carousel>
          </Panel>
        </div>
      )}

      {tab === "rite" && (
        <div className="space-y-4">
          {saved && <Saved>The Tribunal is recorded. Rest well.</Saved>}
          <Panel>
            <Eyebrow>The Nightly Tribunal · {formatDate(today, { weekday: "long", day: "numeric", month: "long" })}</Eyebrow>
            <p className="mt-2 font-serif text-xl leading-snug text-[#EDE6D6]">{NIGHTLY_QUESTION}</p>
            <form action={saveNight} className="mt-4 space-y-4">
              <fieldset>
                <legend className="text-xs text-[#9C8F74]">The Daily Rite: tick what you practised today</legend>
                <div className="mt-2 grid gap-1.5">
                  {RITE.map((r) => (
                    <label key={r.key} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-neutral-800 bg-[#0E0F13] px-3 py-2 has-[:checked]:border-[#D4A548]/60 has-[:checked]:bg-[#D4A548]/10">
                      <input type="checkbox" name={`rite_${r.key}`} defaultChecked={!!tonight?.rite?.[r.key]} className="h-5 w-5 shrink-0 accent-[#D4A548]" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-neutral-100">{r.practice}</span>
                        <span className="block text-xs text-[#9C8F74]">{r.intention}</span>
                      </span>
                      <span className="shrink-0 font-serif text-[11px] tracking-wider text-[#E9C46A]/80">{r.seat}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-xs text-[#9C8F74]">Did my actions today reflect the person I am trying to become?</legend>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(["yes", "partly", "no"] as const).map((k) => (
                    <label key={k} className="cursor-pointer">
                      <input type="radio" name="answer" value={k} defaultChecked={tonight?.answer === k} className="peer sr-only" />
                      <span className="flex min-h-11 items-center justify-center rounded-lg border border-neutral-800 text-sm text-neutral-300 peer-checked:border-[#D4A548] peer-checked:bg-[#D4A548]/15 peer-checked:text-[#E9C46A] peer-focus-visible:ring-2 peer-focus-visible:ring-[#D4A548]">{ANSWER[k].label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs text-[#9C8F74]">One win<input name="win" maxLength={1000} defaultValue={tonight?.win ?? ""} className={field} /></label>
                <label className="block text-xs text-[#9C8F74]">One lesson<input name="lesson" maxLength={1000} defaultValue={tonight?.lesson ?? ""} className={field} /></label>
                <label className="block text-xs text-[#9C8F74]">One correction for tomorrow<input name="correction" maxLength={1000} defaultValue={tonight?.correction ?? ""} className={field} /></label>
              </div>
              <div className="sticky-save"><GoldButton className="w-full sm:w-auto">{tonight ? "Update tonight's Tribunal" : "Close the day"}</GoldButton></div>
              <p className="text-[11px] text-[#9C8F74]">{RITE_NOTE}</p>
            </form>
          </Panel>

          {days && days.length > 0 && (
            <>
              <Panel>
                <Title sub="Each column is a night; filled squares are the practices you kept. Newest on the right.">The last 14 nights</Title>
                <div className="overflow-x-auto">
                  <table className="text-[11px]">
                    <tbody>
                      {RITE.map((r) => (
                        <tr key={r.key}>
                          <td className="whitespace-nowrap pr-3 text-[#9C8F74]">{r.seat}</td>
                          {Array.from({ length: 14 }, (_, i) => addDaysISO(today, i - 13)).map((d) => {
                            const row = days.find((x) => x.day === d);
                            return <td key={d} className="p-0.5"><span className={`block h-4 w-4 rounded-sm ${row?.rite?.[r.key] ? "bg-[#D4A548]" : row ? "bg-neutral-700" : "bg-neutral-800/60"}`} title={`${d} ${r.practice}`} /></td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
              <div className="space-y-2">
                {groupBy(days, (d) => d.day.slice(0, 7)).map(([m, rows], i) => (
                  <Folder key={m} title={monthLabel(rows[0].day)} count={rows.length} latest={rows[0].correction || rows[0].win || rows[0].lesson} open={i === 0}>
                    <div className="space-y-2">
                      {rows.map((d) => {
                        const kept = RITE.filter((r) => d.rite?.[r.key]).length;
                        return (
                          <div key={d.day} className="rounded-lg border border-neutral-800 p-3 text-sm">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-medium text-neutral-300">{formatDate(d.day, { weekday: "short", day: "numeric", month: "short" })}</span>
                              {d.answer && <span className={`rounded-full px-2 py-0.5 ${ANSWER[d.answer]?.cls}`}>{ANSWER[d.answer]?.label}</span>}
                              <span className="text-[#9C8F74]">Rite {kept}/7</span>
                            </div>
                            {d.win && <p className="mt-1.5 text-neutral-300"><span className="text-neutral-500">Win:</span> {d.win}</p>}
                            {d.lesson && <p className="mt-1 text-neutral-300"><span className="text-neutral-500">Lesson:</span> {d.lesson}</p>}
                            {d.correction && <p className="mt-1 text-neutral-300"><span className="text-neutral-500">Correction:</span> {d.correction}</p>}
                          </div>
                        );
                      })}
                    </div>
                  </Folder>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {tab === "council" && <WeeklyCouncil weeks={weeks ?? []} w={sp.w} thisWeek={thisWeek} saved={saved} />}

      {tab === "council7" && (
        <div className="space-y-4">
          {saved && <Saved>The Council has been heard.</Saved>}
          <SlideDeck
            id="shadayu-council"
            title="The Council of Seven"
            start={COUNCIL.findIndex((c) => c.key === seat.key)}
            label="Meet the Council as slides"
            slides={COUNCIL.map((c) => ({ key: c.key, eyebrow: `${c.virtue} · ${c.domain}${c.key === seat.key ? " · presides today" : ""}`, title: c.name, body: <><p className="font-serif text-xl italic text-[#EDE6D6]">&ldquo;{c.question}&rdquo;</p><p>{c.story}</p><p className="text-neutral-100">{c.lesson}</p></> }))}
          />
          <Carousel label="The Council of Seven">
            {COUNCIL.map((s) => (
              <Panel key={s.key} className={s.key === seat.key ? "!border-[#E0622A]/60" : ""}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-serif text-base font-bold tracking-wider text-[#E9C46A]">{s.name.toUpperCase()}</p>
                  <p className="text-[11px] text-[#9C8F74]">{s.key === seat.key ? "presides today" : s.domain}</p>
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E0622A]">{s.virtue}</p>
                <p className="mt-2 font-serif text-[15px] italic text-[#EDE6D6]">&ldquo;{s.question}&rdquo;</p>
                <p className="mt-2 text-xs leading-relaxed text-[#C9C3B6]">{s.story} {s.lesson}</p>
              </Panel>
            ))}
          </Carousel>
          <Panel>
            <Title>The Balance Clause</Title>
            <p className="text-sm leading-relaxed text-neutral-300">{BALANCE_CLAUSE}</p>
          </Panel>
          <Panel id="convene">
            <Title sub="Before any major decision (a job, an investment, a relationship, a public stand), answer all seven questions honestly.">Convene the Council</Title>
            <form action={saveDecision} className="space-y-3">
              <label className="block text-xs text-[#9C8F74]">The decision before the Council<input name="title" required maxLength={200} placeholder="e.g. Accept the analyst offer at Mwango Capital?" className={field} /></label>
              {COUNCIL.map((s) => (
                <label key={s.key} className="block text-xs text-[#9C8F74]"><span className="font-serif font-bold tracking-wider text-[#E9C46A]">{s.name}</span>: {s.question}<textarea name={`q_${s.key}`} rows={2} maxLength={1000} className={field} /></label>
              ))}
              <label className="block text-xs text-[#9C8F74]">The verdict (leave empty to decide later)<textarea name="verdict" rows={2} maxLength={2000} className={field} /></label>
              <GoldButton className="w-full sm:w-auto">Record the Council</GoldButton>
            </form>
          </Panel>
          <EntryLog id="decisions" title="Council decisions" entries={(entries ?? []).filter((e) => e.kind === "decision")} back="council7" render={(e) => (
            <div className="space-y-1.5">
              {COUNCIL.filter((s) => e.data[s.key]).map((s) => <p key={s.key} className="text-xs text-neutral-300"><span className="text-[#E9C46A]">{s.name}:</span> {e.data[s.key]}</p>)}
              {e.data.verdict && <p className="text-sm text-neutral-100"><span className="text-[#E0622A]">Verdict:</span> {e.data.verdict}</p>}
            </div>
          )} actions={[{ status: "decided", label: "Mark decided" }]} />
        </div>
      )}

      {tab === "emergency" && (
        <div className="space-y-4">
          {saved && <Saved>Logged. Hold the floors; nothing more is required today.</Saved>}
          <Panel className="!border-[#E0622A]/50">
            <div className="flex items-start gap-3">
              <ShieldAlert size={20} className="mt-0.5 shrink-0 text-[#E0622A]" />
              <div>
                <Title sub="When fire comes (loss, failure, temptation, grief, overwhelm) this protocol takes effect.">The State of Emergency</Title>
                <p className="text-sm text-neutral-300"><span className="font-semibold text-[#E9C46A]">Suspension clause.</span> {SUSPENSION}</p>
              </div>
            </div>
          </Panel>
          <Panel>
            <form action={saveEmergency} className="space-y-4">
              <label className="block text-xs text-[#9C8F74]">What has come?<input name="title" maxLength={200} placeholder="Name it in a few words" className={field} /></label>
              {EMERGENCY.map((s, i) => (
                <div key={s.key} className="rounded-lg border border-neutral-800 bg-[#0E0F13] p-3">
                  <p className="text-sm text-neutral-100"><span className="mr-2 font-serif text-[#E9C46A]">{i + 1}.</span><span className="font-semibold">{s.name}</span> <span className="text-neutral-400">{s.text}</span></p>
                  {s.key === "divide" ? (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <label className="block text-xs text-[#9C8F74]">Within my control<textarea name="control" rows={3} className={field} /></label>
                      <label className="block text-xs text-[#9C8F74]">Not within my control<textarea name="notControl" rows={3} className={field} /></label>
                    </div>
                  ) : s.key === "floors" ? (
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {FLOORS.map((f, j) => (
                        <label key={f} className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-800 px-2.5 text-sm text-neutral-200 has-[:checked]:border-[#D4A548]/60"><input type="checkbox" name={`floor_${j}`} className="h-5 w-5 accent-[#D4A548]" />{f}</label>
                      ))}
                    </div>
                  ) : s.key === "counsel" ? (
                    <label className="mt-2 block text-xs text-[#9C8F74]">Who will I speak to?<input name="who" maxLength={200} className={field} /></label>
                  ) : s.key === "pause" ? (
                    <input type="hidden" name="e_pause" value="" />
                  ) : (
                    <textarea name={`e_${s.key}`} rows={2} maxLength={2000} placeholder={s.key === "consult" ? "The principle I must keep… The right action that is mine…" : "What does this ask of me?"} className={field} />
                  )}
                </div>
              ))}
              <GoldButton className="w-full sm:w-auto">Record the protocol</GoldButton>
            </form>
          </Panel>
          <EntryLog id="log" title="Emergencies weathered" entries={(entries ?? []).filter((e) => e.kind === "emergency")} back="emergency" render={(e) => (
            <div className="space-y-1 text-xs text-neutral-300">
              {e.data.control && <p><span className="text-[#E9C46A]">In my control:</span> {e.data.control}</p>}
              {e.data.notControl && <p><span className="text-[#9C8F74]">Not in my control:</span> {e.data.notControl}</p>}
              {e.data.floors && <p><span className="text-[#9C8F74]">Floors held:</span> {e.data.floors}</p>}
              {e.data.consult && <p><span className="text-[#E9C46A]">Shadrach &amp; Jatayu:</span> {e.data.consult}</p>}
              {e.data.who && <p><span className="text-[#9C8F74]">Counsel:</span> {e.data.who}</p>}
              {e.data.meaning && <p><span className="text-[#E0622A]">Meaning:</span> {e.data.meaning}</p>}
            </div>
          )} actions={[{ status: "resolved", label: "Weathered it" }]} />
        </div>
      )}

      {tab === "laws" && (
        <div className="space-y-4">
          <Panel>
            <Title sub="Binding obligations, not aspirations.">The Ten Laws</Title>
            <SlideDeck id="shadayu-laws" title="Laws, rights and red lines" className="mb-3" label="Recite as slides" slides={[
              ...LAWS.map((l, i) => ({ key: `law${i}`, eyebrow: `Law ${String(i + 1).padStart(2, "0")} of 10${i === 0 ? " · entrenched" : ""}${[0, 4, 5].includes(i) ? " · never suspended" : ""}`, title: l, body: null })),
              ...RIGHTS.map((r) => ({ key: r.name, eyebrow: "The Rights of the Spirit", title: r.name, body: <p className="text-lg">{r.text}</p> })),
              { key: "red", eyebrow: "Forbidden without exception", title: "The Red Lines", body: <ul className="space-y-2">{RED_LINES.map((r) => <li key={r}>• {r}</li>)}</ul> },
            ]} />
            <ol className="space-y-2">
              {LAWS.map((l, i) => (
                <li key={l} className="flex gap-3 rounded-lg border border-neutral-800 bg-[#0E0F13] px-3 py-2.5">
                  <span className="w-6 shrink-0 font-serif text-sm font-bold text-[#E9C46A]">{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1 text-sm text-neutral-100">{l}</span>
                  {i === 0 && <span className="shrink-0 self-start rounded-full bg-[#D4A548]/15 px-2 py-0.5 text-[10px] text-[#E9C46A]"><Lock size={10} className="mr-0.5 inline" />entrenched</span>}
                  {[0, 4, 5].includes(i) && <span className="shrink-0 self-start rounded-full bg-[#E0622A]/15 px-2 py-0.5 text-[10px] text-[#F2A03D]">never suspended</span>}
                </li>
              ))}
            </ol>
          </Panel>
          <Panel>
            <Title sub="A constitution that only commands will break the one it governs. These rights no ambition may revoke (entrenched).">The Rights of the Spirit</Title>
            <ul className="space-y-2">
              {RIGHTS.map((r) => <li key={r.name} className="text-sm text-neutral-300"><span className="font-semibold text-[#E9C46A]">{r.name}</span> {r.text}</li>)}
            </ul>
          </Panel>
          <Panel className="!border-rose-900/60">
            <Title sub="Drawn from Laws 1, 5, 6, 7 and 8. Forbidden without exception.">The Red Lines</Title>
            <ul className="space-y-2">
              {RED_LINES.map((r) => <li key={r} className="flex gap-2 text-sm text-neutral-200"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />{r}</li>)}
            </ul>
          </Panel>
          <Panel>
            <Title sub={SUPREMACY}>Order of authority</Title>
            <ol className="space-y-1.5">
              {ORDER_OF_AUTHORITY.map((o, i) => <li key={o} className="text-sm text-neutral-300"><span className="mr-2 font-serif text-[#E9C46A]">{i + 1}.</span>{o}</li>)}
            </ol>
            <p className="mt-2 text-xs text-[#9C8F74]">When guidance conflicts, the higher prevails.</p>
          </Panel>
        </div>
      )}

      {tab === "chapters" && (
        <div className="space-y-4">
          {saved && <Saved>Chapter declared.</Saved>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-neutral-400">My life proceeds through five chapters. I advance not by age but by evidence.</p>
            <SlideDeck id="shadayu-chapters" title="The five chapters" start={CHAPTERS.findIndex((c) => c.key === chapter.key)} slides={CHAPTERS.map((c) => ({ key: c.key, eyebrow: `Chapter ${c.n}${c.key === chapter.key ? " · current" : ""}`, title: `${c.name}: ${c.mandate}`, body: <><p className="text-lg text-neutral-100">{c.body}</p><p><span className="text-neutral-500">Aim:</span> {c.aim}</p><p><span className="text-neutral-500">Complete when:</span> {c.sign}</p></> }))} />
          </div>
          <ol className="relative space-y-3 border-l border-[#D4A548]/30 pl-5">
            {CHAPTERS.map((c, i) => {
              const cur = c.key === chapter.key;
              const past = CHAPTERS.findIndex((x) => x.key === chapter.key) > i;
              return (
                <li key={c.key} className="relative">
                  <span className={`absolute -left-[29px] top-4 flex h-4 w-4 items-center justify-center rounded-full border ${cur ? "border-[#E0622A] bg-[#E0622A]" : past ? "border-[#D4A548] bg-[#D4A548]" : "border-[#D4A548]/40 bg-[#0E0F13]"}`}>{past && <Check size={10} className="text-[#0E0F13]" />}</span>
                  <Panel className={cur ? "!border-[#E0622A]/60" : ""}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-serif text-base font-bold tracking-wider text-[#E9C46A]">{c.n}. {c.name.toUpperCase()}</p>
                      {cur && <span className="rounded-full bg-[#E0622A]/20 px-2 py-0.5 text-[11px] text-[#F2A03D]">current chapter{profile?.chapterSince ? ` since ${formatDate(profile.chapterSince)}` : ""}</span>}
                    </div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#E0622A]">{c.mandate}</p>
                    <p className="mt-2 text-sm leading-relaxed text-neutral-300">{c.body}</p>
                    <p className="mt-2 text-sm text-neutral-200"><span className="text-[#9C8F74]">Aim:</span> {c.aim}</p>
                    <p className="mt-1 text-sm text-neutral-200"><span className="text-[#9C8F74]">Sign that it is complete:</span> {c.sign}</p>
                  </Panel>
                </li>
              );
            })}
          </ol>
          <Panel>
            <Title sub="Renewed each Annual Convention.">Declare my current chapter</Title>
            <form action={declareChapter} className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-xs text-[#9C8F74]">Chapter
                <select name="chapter" defaultValue={chapter.key} className={field}>
                  {CHAPTERS.map((c) => <option key={c.key} value={c.key}>{c.n}. {c.name}: {c.mandate}</option>)}
                </select>
              </label>
              <GoldButton>Declare</GoldButton>
            </form>
          </Panel>
        </div>
      )}

      {tab === "constitution" && <Constitution entries={(entries ?? []).filter((e) => e.kind === "amendment")} profile={profile} today={today} sp={sp} chapterName={chapter.name} />}

      <TabFooter tabs={nav} active={tab} />
    </div>
  );
}

function WeeklyCouncil({ weeks, w, thisWeek, saved }: { weeks: Week[]; w?: string; thisWeek: string; saved: boolean }) {
  const week = w && /^\d{4}-\d{2}-\d{2}$/.test(w) && weekStartOf(w) <= thisWeek ? weekStartOf(w) : thisWeek;
  const row = weeks.find((x) => x.weekStart === week);
  const recent = weeks.slice(0, 8).reverse();
  return (
    <div className="space-y-4">
      {saved && <Saved>The Weekly Council is recorded.</Saved>}
      <Panel>
        <div className="mb-3 flex items-center justify-between gap-2">
          <Link href={`/shadayu?tab=council&w=${addDaysISO(week, -7)}`} aria-label="Previous week" className="flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 hover:bg-neutral-800"><ChevronLeft size={18} /></Link>
          <div className="text-center">
            <Eyebrow>The Weekly Council</Eyebrow>
            <p className="font-serif text-sm text-[#EDE6D6]">Week of {formatDate(week, { day: "numeric", month: "short", year: "numeric" })}</p>
          </div>
          {week < thisWeek ? <Link href={`/shadayu?tab=council&w=${addDaysISO(week, 7)}`} aria-label="Next week" className="flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 hover:bg-neutral-800"><ChevronRight size={18} /></Link> : <span className="w-10" />}
        </div>
        <p className="mb-3 text-xs text-[#9C8F74]">Score each pillar 1 to 5 against its standard. A pillar at 1 or 2 has slipped below its floor: give it one concrete action for the coming week.</p>
        <form action={saveWeek} className="space-y-2.5">
          <input type="hidden" name="week" value={week} />
          {PILLARS.map((p) => {
            const s = row?.scores?.[p.key];
            return (
              <fieldset key={p.key} className="rounded-lg border border-neutral-800 bg-[#0E0F13] p-3">
                <legend className="sr-only">{p.name}</legend>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-neutral-100">{p.name} <span className="font-serif text-[11px] font-normal text-[#E9C46A]/80">· {p.steward}</span></p>
                    <p className="text-xs text-[#9C8F74]">Floor: {p.floor}</p>
                  </div>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n} className="cursor-pointer">
                        <input type="radio" name={`score_${p.key}`} value={n} defaultChecked={s === n} className="peer sr-only" />
                        <span className={`flex h-10 w-10 items-center justify-center rounded-lg border text-sm peer-focus-visible:ring-2 peer-focus-visible:ring-[#D4A548] ${n <= 2 ? "border-rose-900/60 text-rose-300 peer-checked:bg-rose-500/25" : "border-neutral-700 text-neutral-300 peer-checked:bg-[#D4A548] peer-checked:text-[#0E0F13]"}`}>{n}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <input name={`action_${p.key}`} maxLength={500} defaultValue={row?.actions?.[p.key] ?? ""} placeholder="One concrete action for the week (needed if below the floor)" className={`${field} text-xs`} />
              </fieldset>
            );
          })}
          <label className="block text-xs text-[#9C8F74]">Notes from the Council<textarea name="note" rows={2} maxLength={2000} defaultValue={row?.note ?? ""} className={field} /></label>
          <div className="sticky-save"><GoldButton className="w-full sm:w-auto">{row ? "Update the Council" : "Record the Council"}</GoldButton></div>
        </form>
      </Panel>

      {recent.length > 0 && (
        <Panel>
          <Title sub="The last eight Councils, oldest on the left. Rose marks a pillar below its floor.">Pillars over time</Title>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[20rem] text-xs">
              <thead>
                <tr className="text-[#9C8F74]"><th className="pb-1 text-left font-normal">Pillar</th>{recent.map((r) => <th key={r.weekStart} className="pb-1 font-normal">{formatDate(r.weekStart, { day: "numeric", month: "short" })}</th>)}</tr>
              </thead>
              <tbody>
                {PILLARS.map((p) => (
                  <tr key={p.key}>
                    <td className="whitespace-nowrap py-0.5 pr-2 text-neutral-300">{p.name}</td>
                    {recent.map((r) => {
                      const s = r.scores?.[p.key];
                      return <td key={r.weekStart} className="p-0.5 text-center"><span className={`inline-flex h-6 w-7 items-center justify-center rounded ${s ? (s <= 2 ? "bg-rose-500/25 text-rose-200" : s >= 4 ? "bg-[#D4A548] text-[#0E0F13]" : "bg-[#D4A548]/30 text-[#EDE6D6]") : "bg-neutral-800/60 text-neutral-600"}`}>{s ?? "·"}</span></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

function EntryLog({ id, title, entries, back, render, actions }: { id: string; title: string; entries: Entry[]; back: string; render: (e: Entry) => React.ReactNode; actions: { status: string; label: string }[] }) {
  if (!entries.length) return null;
  return (
    <div id={id} className="scroll-mt-24">
      <h3 className="mb-2 font-serif text-sm font-bold uppercase tracking-[0.18em] text-[#E9C46A]">{title}</h3>
      <div className="space-y-2">
        {entries.map((e) => (
          <Folder key={e.id} title={e.title} count={0} latest={`${formatDate(e.day)} · ${e.status}`} tint={e.status === "open" ? "hidden" : "hidden"}>
            <div className="space-y-3">
              <p className="text-[11px] text-[#9C8F74]">{formatDate(e.day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {e.status}</p>
              {render(e)}
              <div className="flex flex-wrap gap-2">
                {e.status === "open" && actions.map((a) => (
                  <form key={a.status} action={setEntryStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value={a.status} /><input type="hidden" name="back" value={back} /><GhostButton>{a.label}</GhostButton></form>
                ))}
                <form action={setEntryStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value="delete" /><input type="hidden" name="back" value={back} /><GhostButton className="!border-neutral-800 !text-neutral-500">Delete</GhostButton></form>
              </div>
            </div>
          </Folder>
        ))}
      </div>
    </div>
  );
}

function Article({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-[#D4A548]/15 pt-4 first:border-0 first:pt-0">
      <h3 className="font-serif text-sm font-bold tracking-wider text-[#E9C46A]">{n && <span className="mr-2 text-[#9C8F74]">Article {n}</span>}{title}</h3>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-neutral-300">{children}</div>
    </section>
  );
}

function Constitution({ entries, profile, today, sp, chapterName }: { entries: Entry[]; profile: Profile | null; today: string; sp: { signed?: string; convened?: string; cooling?: string }; chapterName: string }) {
  const proposed = entries.filter((e) => e.status === "proposed");
  const decided = entries.filter((e) => e.status !== "proposed").reverse();
  const arts: { n: string; title: string; body: React.ReactNode }[] = [
    { n: "", title: "Preamble", body: (<>{PREAMBLE.map((p) => <p key={p}>{p}</p>)}</>) },
    { n: "I", title: "Name, Nature and Supremacy", body: (<><p><b className="text-neutral-100">§1. The Name.</b> This philosophy and this life shall be called SHADAYU, a created name joining <i>Shadrach</i> (conviction under fire) and <i>Jatayu</i> (courage in defence of the right). It is a symbol, not a translation.</p>
            <p><b className="text-neutral-100">§2. The Motto.</b> <i>{MOTTO.join(" ")}</i></p>
            <p><b className="text-neutral-100">§3. Supremacy.</b> {SUPREMACY}</p>
            <p><b className="text-neutral-100">§4. Order of Authority.</b> When guidance conflicts, the higher prevails: {ORDER_OF_AUTHORITY.map((o, i) => `(${i + 1}) ${o}`).join("; ")}.</p></>) },
    { n: "II", title: "Declaration of Purpose", body: (<><p>I exist to become <b className="text-neutral-100">{PURPOSE.charAt(0).toLowerCase() + PURPOSE.slice(1)}</b></p><p>{CREED.replace("To live", "I shall live")}</p></>) },
    { n: "III", title: "The Council of Seven", body: (<><p>Seven archetypes hold permanent seats in my inner council. Each guards a virtue and asks one question. Before any major decision I shall convene the Council and answer all seven questions honestly.</p>
            <ul className="space-y-1">{COUNCIL.map((s) => <li key={s.key}><b className="text-neutral-100">{s.name}</b> ({s.virtue}, {s.domain}): <i>{s.question}</i></li>)}</ul>
            <p><b className="text-neutral-100">§1. The Balance Clause.</b> {BALANCE_CLAUSE}</p>
            <p><Link href="/shadayu?tab=council7#convene" className="text-[#E9C46A] underline">Convene the Council →</Link></p></>) },
    { n: "IV", title: "The Seven Pillars", body: (<><p>My life is governed in seven domains. Each has a standard (the ideal) and a floor (the minimum I keep even on my worst days). Floors may be revised at the Annual Convention.</p>
            <ul className="space-y-1.5">{PILLARS.map((p) => <li key={p.key}><b className="text-neutral-100">{p.name}</b> ({p.steward}). Standard: {p.standard} Floor: {p.floor}.</li>)}</ul></>) },
    { n: "V", title: "The Ten Laws", body: (<><p>These are binding obligations, not aspirations.</p><ol className="list-decimal space-y-1 pl-5">{LAWS.map((l) => <li key={l}>{l}</li>)}</ol></>) },
    { n: "VI", title: "The Rights of the Spirit", body: (<><p>A constitution that only commands will break the one it governs. I therefore grant myself these rights, which no ambition may revoke:</p><ol className="list-decimal space-y-1 pl-5">{RIGHTS.map((r) => <li key={r.name}><b className="text-neutral-100">{r.name}</b> {r.text}</li>)}</ol></>) },
    { n: "VII", title: "The Red Lines", body: (<><p>Drawn from Laws 1, 5, 6, 7 and 8, these acts are forbidden without exception:</p><ul className="list-disc space-y-1 pl-5">{RED_LINES.map((r) => <li key={r}>{r}</li>)}</ul></>) },
    { n: "VIII", title: "The Five Chapters of the Journey", body: (<><p>My life proceeds through five chapters. I advance not by age but by evidence.</p>
            <ul className="space-y-1">{CHAPTERS.map((c) => <li key={c.key}><b className="text-neutral-100">{c.n}. {c.name}</b>: {c.mandate}. Aim: {c.aim} Complete when: {c.sign}</li>)}</ul>
            <p><b className="text-neutral-100">Declared current chapter:</b> {chapterName}. <Link href="/shadayu?tab=chapters" className="text-[#E9C46A] underline">Change</Link></p></>) },
    { n: "IX", title: "The Daily Rite", body: (<><ul className="space-y-1">{RITE.map((r) => <li key={r.key}><b className="text-neutral-100">{r.practice}</b>: {r.intention} ({r.seat}).</li>)}<li><b className="text-neutral-100">Evening review</b>: assess choices honestly; learn and reset (all seven).</li></ul>
            <p>{RITE_NOTE}</p></>) },
    { n: "X", title: "The Courts of Review", body: (<><p>A law without review is a wish. My conduct shall be examined at four levels:</p>
            <ol className="list-decimal space-y-1 pl-5">{COURTS.map((c) => <li key={c.name}><b className="text-neutral-100">{c.name}</b> ({c.when}). {c.text}</li>)}</ol></>) },
    { n: "XI", title: "The State of Emergency", body: (<><p>When fire comes (loss, failure, temptation, grief, overwhelm) this protocol takes effect:</p>
            <ol className="list-decimal space-y-1 pl-5">{EMERGENCY.map((e) => <li key={e.key}><b className="text-neutral-100">{e.name}</b> {e.text}</li>)}</ol>
            <p><b className="text-neutral-100">Suspension clause.</b> {SUSPENSION}</p></>) },
    { n: "XII", title: "The Philosophical Counsel", body: (<><p>The following teachers advise, but do not govern:</p><ul className="space-y-1">{COUNSEL.map((c) => <li key={c.school}><b className="text-neutral-100">{c.school} ({c.teacher}):</b> {c.text}</li>)}</ul></>) },
    { n: "XIII", title: "The Emblem", body: (<><ul className="space-y-1">{EMBLEM.map((e) => <li key={e.name}><b className="text-neutral-100">{e.name}:</b> {e.text}</li>)}</ul></>) },
    { n: "XIV", title: "Amendments", body: (<><ol className="list-decimal space-y-1 pl-5">{AMENDMENT_RULES.map((a) => <li key={a}>{a}</li>)}</ol></>) }
  ];
  const slides = [
    ...arts.map((a) => ({ key: a.title, eyebrow: a.n ? `Article ${a.n}` : "The Constitution of SHADAYU", title: a.title, body: a.body })),
    { key: "oath", eyebrow: "Article XV", title: "The Oath", body: <>{OATH.map((o) => <p key={o} className="font-serif italic text-neutral-100">{o}</p>)}<p className="font-serif font-bold tracking-wider text-[#E9C46A]">{MOTTO.join(" ")}</p></> },
    ...REMINDERS.map((r) => ({ key: r.name, eyebrow: "The three reminders", title: r.name, body: <p className="text-lg text-neutral-100">{r.text}</p> })),
  ];
  return (
    <div className="space-y-4">
      {sp.signed === "1" && <Saved>The Oath is signed.</Saved>}
      {sp.convened === "1" && <Saved>The Annual Convention is held: the Oath is renewed, and proposed amendments may be adopted today.</Saved>}
      {sp.cooling === "1" && <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200" role="status">That amendment is still cooling off. It can be adopted 30 days after it was written, or at the Annual Convention.</p>}

      <Panel>
        <div className="text-center">
          <Eyebrow>The supreme law of an unconquerable spirit</Eyebrow>
          <h2 className="mt-1 font-serif text-2xl font-bold tracking-wider text-[#E9C46A]">The Constitution of SHADAYU</h2>
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C9C3B6]">{MOTTO.join(" ")}</p>
          <SlideDeck id="shadayu-constitution" title="The Constitution of SHADAYU" slides={slides} label="Read the Constitution as slides" className="mt-4" />
        </div>
        <div className="mt-6 space-y-4">
          {arts.map((a) => <Article key={a.title} n={a.n} title={a.title}>{a.body}</Article>)}
        </div>
      </Panel>

      <Panel id="amendments">
        <Title sub="Write an amendment today; it cools off for 30 days and can then be adopted, or adopted at the Annual Convention. Entrenched provisions cannot be repealed.">The amendment record</Title>
        <form action={proposeAmendment} className="space-y-2">
          <label className="block text-xs text-[#9C8F74]">Proposed amendment<textarea name="text" rows={2} maxLength={2000} required className={field} /></label>
          <label className="block text-xs text-[#9C8F74]">Reason<input name="reason" maxLength={2000} className={field} /></label>
          <label className="block text-xs text-[#9C8F74]">It makes me more…
            <select name="test" className={field}>{["honest", "courageous", "wise", "disciplined", "compassionate"].map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          <GhostButton>Write the amendment</GhostButton>
        </form>
        {(proposed.length > 0 || decided.length > 0) && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[28rem] text-xs">
              <thead><tr className="text-left text-[#9C8F74]"><th className="py-1 pr-2 font-normal">Date</th><th className="py-1 pr-2 font-normal">Amendment</th><th className="py-1 pr-2 font-normal">Reason</th><th className="py-1 font-normal">Status</th></tr></thead>
              <tbody>
                {[...proposed, ...decided].map((e) => {
                  const left = 30 - daysBetween(e.day, today);
                  return (
                    <tr key={e.id} className="border-t border-neutral-800 align-top text-neutral-300">
                      <td className="whitespace-nowrap py-2 pr-2">{formatDate(e.day)}</td>
                      <td className="py-2 pr-2 text-neutral-100">{e.title}</td>
                      <td className="py-2 pr-2">{e.data.reason}{e.data.test ? ` (more ${e.data.test})` : ""}</td>
                      <td className="py-2">
                        {e.status === "proposed" ? (
                          <div className="flex flex-wrap gap-1">
                            <span className="w-full text-[#9C8F74]">{left > 0 ? `cooling off, ${left}d left` : "ready to adopt"}</span>
                            <form action={setEntryStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value="adopted" /><input type="hidden" name="back" value="constitution" /><GhostButton className="!min-h-8">Adopt</GhostButton></form>
                            <form action={setEntryStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value="rejected" /><input type="hidden" name="back" value="constitution" /><GhostButton className="!min-h-8 !border-neutral-800 !text-neutral-500">Reject</GhostButton></form>
                          </div>
                        ) : <span className={e.status === "adopted" ? "text-emerald-300" : "text-neutral-500"}>{e.status}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel id="oath" className="text-center">
        <Eyebrow>Article XV</Eyebrow>
        <h3 className="mt-1 font-serif text-xl font-bold tracking-wider text-[#E9C46A]">The Oath</h3>
        <div className="mx-auto mt-3 max-w-xl space-y-3 font-serif text-[15px] italic leading-relaxed text-[#EDE6D6]">{OATH.map((o) => <p key={o}>{o}</p>)}</div>
        <p className="mt-4 font-serif text-lg font-bold tracking-wider text-[#E9C46A]">{MOTTO.map((m) => <span key={m} className="block">{m.toUpperCase()}</span>)}</p>
        <p className="mt-4 text-sm text-neutral-300">{profile?.oathSignedOn ? <>Signed: <b className="text-neutral-100">Shadrack</b> · {formatDate(profile.oathSignedOn, { day: "numeric", month: "long", year: "numeric" })}</> : "Not yet signed."}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <form action={signOath}><GoldButton>{profile?.oathSignedOn ? "Renew the Oath" : "Sign the Oath"}</GoldButton></form>
          <form action={holdConvention}><GhostButton>Hold the Annual Convention today</GhostButton></form>
        </div>
        {profile?.conventionOn && <p className="mt-2 text-[11px] text-[#9C8F74]">Last Annual Convention: {formatDate(profile.conventionOn)}</p>}
      </Panel>

      <Panel>
        <Title>A living philosophy</Title>
        <p className="text-sm leading-relaxed text-neutral-300">{LIVING_NOTE}</p>
        <p className="mt-3 text-xs italic text-[#9C8F74]">{TRADITIONS_NOTE}</p>
      </Panel>
    </div>
  );
}
