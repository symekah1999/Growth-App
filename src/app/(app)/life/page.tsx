import { requireUser } from "@/lib/auth";
import { nairobiToday } from "@/lib/challenge";
import { lifeStatus } from "@/lib/hubs";
import { HomeHub } from "@/components/HomeHub";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser();
  const status = await lifeStatus(user.id, nairobiToday()).catch(() => ({}));
  return <HomeHub home="life" status={status} />;
}
