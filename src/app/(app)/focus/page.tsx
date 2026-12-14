import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { nairobiToday } from "@/lib/challenge";
import { planInput } from "@/lib/agent";
import { getAccount, settingsOf } from "@/lib/google";
import { FocusTimer } from "./FocusTimer";

export const metadata = { title: "Deep work · Growth OS" };

export default async function FocusPage() {
  const user = await requireUser();
  const today = nairobiToday();
  const [input, acct] = await Promise.all([planInput(user.id, today).catch(() => null), process.env.GOOGLE_CLIENT_ID ? getAccount(user.id).catch(() => null) : null]);
  const linked = !!acct && acct !== "missing";
  const minutes = settingsOf(linked ? acct : null).deepMinutes;
  return (
    <div className="mx-auto max-w-lg">
      <FocusTimer task={input?.oneThing ?? ""} minutes={minutes} linked={linked} />
      <p className="mt-6 text-center text-xs text-neutral-500">
        Phone face down, notifications off. <Link href="/today" className="underline">Back to Today</Link>
      </p>
    </div>
  );
}
