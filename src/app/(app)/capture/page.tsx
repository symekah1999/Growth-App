import { requireUser } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";
import { CaptureForm } from "@/components/CaptureForm";
import { photoUrl } from "@/lib/images";

export default async function CapturePage({ searchParams }: { searchParams: Promise<{ title?: string; text?: string; url?: string; voice?: string; kind?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  // Shared from another app (share sheet → Growth OS): start with what was shared.
  const shared = [sp.title, sp.text, sp.url].filter(Boolean).join("\n").slice(0, 4000);
  return (
    <div>
      <PageHeader image={photoUrl("journal")} title="Quick capture" subtitle="Type or speak. Works offline, and you can share text or links here from any app." />
      <Card>
        <CaptureForm initialText={shared} listen={sp.voice === "1"} initialKind={sp.kind === "todo" || sp.kind === "gratitude" ? sp.kind : "journal"} />
      </Card>
      <p className="mt-3 text-xs text-neutral-500">
        Tip: open this page once while online so it is available offline. Saved notes appear in your Journal, Gratitude and To-dos.
      </p>
    </div>
  );
}
