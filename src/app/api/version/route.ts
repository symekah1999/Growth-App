export const dynamic = "force-dynamic";

/** GET /api/version: the deployed build, so open apps can offer "new version ready". */
export function GET() {
  const v = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || "dev";
  return Response.json({ v }, { headers: { "Cache-Control": "no-store" } });
}
