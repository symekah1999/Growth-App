import Link from "next/link";

export const metadata = { title: "Terms of Service · Growth OS" };

export default function TermsPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-neutral-950 px-5 py-12 text-neutral-300">
      <h1 className="text-2xl font-semibold text-neutral-50">Growth OS — Terms of Service</h1>
      <p className="mt-1 text-sm text-neutral-500">Last updated: December 2026</p>
      <p className="mt-6 text-sm leading-relaxed">
        Growth OS is a private personal app for its owner&apos;s own use. It is provided as is, with
        no warranty, and access is limited to the owner&apos;s account. See the{" "}
        <Link href="/privacy" className="text-indigo-400 hover:underline">
          Privacy Policy
        </Link>{" "}
        for how data is handled.
      </p>
      <p className="mt-8 text-sm">
        <Link href="/login" className="text-indigo-400 hover:underline">
          Back to Growth OS
        </Link>
      </p>
    </main>
  );
}
