import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { googleAccounts } from "@/db/schema-agent";
import { getCurrentUser } from "@/lib/auth";
import { exchangeCode, redirectUri, seal } from "@/lib/google";

export const dynamic = "force-dynamic";

/** GET /api/google/callback: Google sends the owner back here with a one-time code. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const origin = url.origin;
  const back = (q: string) => {
    const res = NextResponse.redirect(`${origin}/agent?v=settings&${q}`);
    res.cookies.delete({ name: "g_oauth_state", path: "/api/google" });
    return res;
  };
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);
  const state = url.searchParams.get("state");
  if (!state || state !== req.cookies.get("g_oauth_state")?.value) return back("err=state");
  if (url.searchParams.get("error")) return back("err=denied");
  const code = url.searchParams.get("code");
  if (!code) return back("err=nocode");
  try {
    const t = await exchangeCode(code, redirectUri(origin));
    if (!t.refresh_token) return back("err=norefresh");
    const values = {
      googleEmail: t.email,
      refreshTokenEnc: seal(t.refresh_token),
      accessToken: t.access_token,
      expiresAt: new Date(Date.now() + (t.expires_in - 30) * 1000),
      scope: t.scope ?? "",
      connectedAt: new Date(),
    };
    await db.insert(googleAccounts).values({ userId: user.id, ...values }).onConflictDoUpdate({ target: googleAccounts.userId, set: values });
    return back("connected=1");
  } catch (e) {
    console.error("Google connect failed", e);
    return back("err=exchange");
  }
}
