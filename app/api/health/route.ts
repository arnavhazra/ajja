import { connection } from "next/server";
import { checkSiteHealth } from "@/lib/health";

// Liveness/readiness probe for uptime checks. Email readiness is reported but
// does not make the public site unhealthy; database and storage do.
export async function GET() {
  await connection();
  const health = await checkSiteHealth();
  return Response.json(health, {
    status: health.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
