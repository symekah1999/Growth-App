import Link from "next/link";

export const metadata = { title: "Privacy Policy · Growth OS" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-neutral-950 px-5 py-12 text-neutral-300">
      <h1 className="text-2xl font-semibold text-neutral-50">Growth OS — Privacy Policy</h1>
      <p className="mt-1 text-sm text-neutral-500">Last updated: December 2026</p>

      <p className="mt-6 text-sm leading-relaxed">
        Growth OS is a private, single-user personal app built and used by its owner, Shadrack
        Symekah. It is not offered to the public and has no other users.
      </p>

      <h2 className="mt-6 text-base font-semibold text-neutral-100">What it accesses</h2>
      <p className="mt-2 text-sm leading-relaxed">
        If the owner chooses to connect Google Calendar, the app reads calendar events and creates,
        moves or deletes events that the owner asks it to. It uses this only to plan the
        owner&apos;s day, time-block to-dos and track activities.
      </p>

      <h2 className="mt-6 text-base font-semibold text-neutral-100">How data is stored</h2>
      <p className="mt-2 text-sm leading-relaxed">
        The Google access token is stored encrypted in the owner&apos;s own private database. Calendar
        data is fetched when needed and is not sold, shared, or used for advertising or to train AI
        models. Disconnecting Google in the app revokes access and deletes the stored token.
      </p>

      <h2 className="mt-6 text-base font-semibold text-neutral-100">Contact</h2>
      <p className="mt-2 text-sm leading-relaxed">
        Questions about this policy can be sent to the owner at the Gmail address shown on the
        Google consent screen.
      </p>

      <p className="mt-8 text-sm">
        <Link href="/login" className="text-indigo-400 hover:underline">
          Back to Growth OS
        </Link>
      </p>
    </main>
  );
}
