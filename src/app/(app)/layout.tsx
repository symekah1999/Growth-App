import { requireUser } from "@/lib/auth";
import { Nav } from "@/components/nav";
import { signOut } from "@/app/logout/actions";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { MobileNav } from "@/components/MobileNav";
import { QueueFlusher } from "@/components/QueueFlusher";
import { CommandPalette, JumpButton } from "@/components/CommandPalette";
import { DensityToggle } from "@/components/DensityToggle";
import { MotionToggle } from "@/components/MotionToggle";
import { SciBackdrop } from "@/components/SciBackdrop";
import { SubmitGuard } from "@/components/SubmitGuard";
import { AppLock } from "@/components/AppLock";
import { Breadcrumbs, PageTransition, RouteTracker } from "@/components/NavChrome";
import { Toaster } from "@/components/Toaster";
import { AppStatus, PullToRefresh } from "@/components/Mobile";
import { Suspense } from "react";
import { LogOut, Sprout } from "lucide-react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <SciBackdrop />
      <MobileNav
        email={user.email ?? ""}
        signOutSlot={
          <form action={signOut} className="border-t border-neutral-800/80 p-3">
            <button
              type="submit"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-neutral-400 transition hover:bg-neutral-800/60 hover:text-neutral-100"
            >
              <LogOut size={16} />
              Sign out
            </button>
          </form>
        }
      />
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col md:flex border-r border-neutral-800/80 bg-neutral-950/70 backdrop-blur-md">
        <div className="border-b border-neutral-800/80 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 shadow-lg shadow-indigo-950/40">
              <Sprout size={16} className="text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-tight text-neutral-50">Growth OS</p>
              <p className="truncate text-xs text-neutral-500">{user.email}</p>
            </div>
          </div>
        </div>
        <div className="px-3 pt-3"><JumpButton className="w-full" /></div>
        <Nav />
        <div className="space-y-1.5 px-3 pb-1"><DensityToggle /><MotionToggle /></div>
        <form action={signOut} className="border-t border-neutral-800/80 p-3">
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-neutral-400 transition hover:bg-neutral-800/60 hover:text-neutral-100"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 [overflow-x:clip]">
        <div className="mx-auto max-w-6xl px-4 py-4 pb-28 sm:px-6 sm:py-5 md:pb-8 lg:px-8"><Breadcrumbs /><PageTransition>{children}</PageTransition></div>
      </main>
      <ChatWidget />
      <QueueFlusher />
      <SubmitGuard />
      <AppLock />
      <CommandPalette />
      <RouteTracker />
      <PullToRefresh />
      <AppStatus />
      <Suspense fallback={null}><Toaster /></Suspense>
    </div>
  );
}
