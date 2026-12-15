import {
  Activity,
  CopyCheck,
  Timer,
  Medal,
  LayoutDashboard,
  Bot,
  NotebookPen,
  Target,
  Flame,
  HeartPulse,
  Sparkles,
  BookOpen,
  Quote,
  ListChecks,
  PiggyBank,
  CreditCard,
  Trophy,
  Mountain,
  Download,
  Compass,
  Lightbulb,
  Heart,
  ClipboardCheck,
  CalendarCheck,
  Search,
  TrendingUp,
  Archive,
  Bell,
  Zap,
  Swords,
  Sunrise,
  Cake,
  Ban,
  Sun,
  ScrollText,
  Network,
  Shield,
  Layers,
  Library,
  Wallet,
  Settings,
  Home,
  CalendarClock,
  type LucideIcon,
  Moon,
  ShieldCheck,
} from "lucide-react";

export type LinkDef = { href: string; label: string; icon: LucideIcon; blurb?: string };
export type NavSection = { key: string; label: string; href?: string; icon: LucideIcon; blurb: string; links: LinkDef[] };

/**
 * Every page in the app, grouped into five homes (plus App settings). Shared by the sidebar,
 * the phone menu and bottom bar, breadcrumbs, the hub pages and the Ctrl+K palette.
 */
export const NAV_SECTIONS: NavSection[] = [
  {
    key: "today",
    label: "Today",
    href: "/today",
    icon: Home,
    blurb: "Your day: rituals, the next action, habits and capture.",
    links: [
      { href: "/today", label: "Today", icon: Sun, blurb: "The next right action and today's floors" },
      { href: "/flow/morning", label: "Start my morning", icon: Sunrise, blurb: "Ritual, one thing, plan and deep work — guided" },
      { href: "/flow/evening", label: "Close my day", icon: Moon, blurb: "Check-ins, gratitude, review and tomorrow — guided" },
      { href: "/challenge/ritual", label: "Daily ritual", icon: Sunrise, blurb: "Open and close the day in 5 minutes" },
      { href: "/agent", label: "Day agent", icon: CalendarClock, blurb: "Your calendar, planned and tracked" },
      { href: "/focus", label: "Deep work", icon: Timer, blurb: "A focus timer on your one thing" },
      { href: "/checkin", label: "Daily check-in", icon: ClipboardCheck, blurb: "Mood, energy and a quick note" },
      { href: "/capture", label: "Quick capture", icon: Zap, blurb: "Get it out of your head in seconds" },
      { href: "/todos", label: "To-Dos", icon: ListChecks, blurb: "Daily, monthly and yearly tasks" },
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, blurb: "All your numbers on one page" },
      { href: "/map", label: "System map", icon: Network, blurb: "Every section and its live status" },
    ],
  },
  {
    key: "programs",
    label: "Programs",
    href: "/programs",
    icon: Layers,
    blurb: "The long game: the challenge, your year, SHADAYU, habits and goals.",
    links: [
      { href: "/challenge", label: "6-Month Challenge", icon: Swords, blurb: "Remove the noise, build the engine, ship the proof" },
      { href: "/year", label: "My year", icon: Cake, blurb: "Birthday to birthday, programmed on purpose" },
      { href: "/shadayu", label: "SHADAYU", icon: Shield, blurb: "Your constitution, Council and courts" },
      { href: "/habits", label: "Habits", icon: Flame, blurb: "Build the daily reps" },
      { href: "/todont", label: "To-don't list", icon: Ban, blurb: "Hold the line on what you avoid" },
      { href: "/goals", label: "Goals", icon: Target, blurb: "Outcomes with pace and progress" },
      { href: "/systems", label: "Life Systems", icon: Compass, blurb: "The systems that run your life" },
      { href: "/review", label: "Weekly review", icon: CalendarCheck, blurb: "Sunday: look back, plan ahead" },
      { href: "/insights", label: "Insights", icon: Lightbulb, blurb: "Patterns, the monthly report and every look-back" },
      { href: "/tracker", label: "Practice tracker", icon: Activity, blurb: "Every practice against its weekly target" },
      { href: "/progress", label: "Progress", icon: Trophy, blurb: "Streaks, wins and milestones" },
      { href: "/character", label: "Character sheet", icon: Medal, blurb: "Your levels and stats, earned by doing" },
      { href: "/trends", label: "Trends", icon: TrendingUp, blurb: "Charts over weeks and months" },
    ],
  },
  {
    key: "faith",
    label: "Mind & Faith",
    href: "/faith",
    icon: Sparkles,
    blurb: "Feed the spirit and the mind: scripture, affirmations, values and truths.",
    links: [
      { href: "/bible", label: "Bible", icon: BookOpen, blurb: "The full KJV with verse of the day" },
      { href: "/affirmations", label: "Affirmations", icon: Sun, blurb: "Speak truth over yourself daily" },
      { href: "/mantras", label: "Mantras & Values", icon: Sparkles, blurb: "Short mantras and core values" },
      { href: "/realities", label: "Realities of Life", icon: Mountain, blurb: "Hard truths worth remembering" },
    ],
  },
  {
    key: "library",
    label: "Library",
    href: "/library",
    icon: Library,
    blurb: "Everything you write and keep: journal, gratitude, lessons and quotes.",
    links: [
      { href: "/journal", label: "Journal", icon: NotebookPen, blurb: "Write it down, see it clearly" },
      { href: "/gratitude", label: "Gratitude", icon: Heart, blurb: "What you're thankful for" },
      { href: "/lessons", label: "Lessons of Life", icon: Lightbulb, blurb: "What life is teaching you" },
      { href: "/quotes", label: "Quotes", icon: Quote, blurb: "Words worth keeping" },
      { href: "/entries", label: "Entries", icon: ScrollText, blurb: "Every entry on one timeline" },
      { href: "/search", label: "Search", icon: Search, blurb: "Find anything you've written" },
    ],
  },
  {
    key: "life",
    label: "Life & Money",
    href: "/life",
    icon: Wallet,
    blurb: "Stewardship and health: savings, debts and recovery.",
    links: [
      { href: "/savings", label: "Savings", icon: PiggyBank, blurb: "Goals and contributions" },
      { href: "/debts", label: "Debt Payoff", icon: CreditCard, blurb: "Pay it down, one payment at a time" },
      { href: "/recovery", label: "Recovery", icon: HeartPulse, blurb: "Stay clean, day by day" },
    ],
  },
  {
    key: "app",
    label: "App",
    icon: Settings,
    blurb: "Assistant, reminders, backup and install.",
    links: [
      { href: "/chat", label: "Assistant", icon: Bot, blurb: "Ask about your data" },
      { href: "/reminders", label: "Reminders", icon: Bell, blurb: "Morning, deep work and evening nudges" },
      { href: "/setup", label: "Setup & safety", icon: ShieldCheck, blurb: "Database steps, keys, backups and app lock" },
      { href: "/tidy", label: "Tidy up", icon: CopyCheck, blurb: "Find and merge anything stored twice" },
      { href: "/export", label: "Backup & export", icon: Archive, blurb: "Download everything" },
      { href: "/install", label: "Install app", icon: Download, blurb: "Phone and desktop" },
    ],
  },
];

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

/** The home and page a path belongs to (longest matching href wins, so /challenge/ritual beats /challenge). */
export function locate(pathname: string): { home: NavSection | null; page: LinkDef | null } {
  if (pathname === "/") return { home: NAV_SECTIONS[0], page: NAV_SECTIONS[0].links[0] };
  let best: { home: NavSection; page: LinkDef } | null = null;
  for (const home of NAV_SECTIONS) {
    for (const page of home.links) {
      if (isActive(pathname, page.href) && (!best || page.href.length > best.page.href.length)) best = { home, page };
    }
  }
  if (best) return best;
  const hub = NAV_SECTIONS.find((h) => h.href && isActive(pathname, h.href));
  return { home: hub ?? null, page: null };
}

/** Pages that are the top of their own stack (no back button on phones). */
export const ROOTS = new Set(["/", "/today", ...NAV_SECTIONS.filter((h) => h.href).map((h) => h.href!)]);
