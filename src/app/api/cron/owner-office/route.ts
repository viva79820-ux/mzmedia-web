import { createRemoteJWKSet, jwtVerify } from "jose";
import { runOffice } from "@/lib/owner-office";
export const maxDuration = 60;
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
const repo = "viva79820-ux/mzmedia-web";
export async function POST(req: Request) {
  const job = new URL(req.url).searchParams.get("job");
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (
    !token ||
    !job ||
    !["research", "morning", "sales"].includes(job) ||
    process.env.VERCEL_ENV !== "production"
  )
    return new Response(null, { status: 401 });
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience: "mzmedia-office-" + job,
      algorithms: ["RS256"],
      maxTokenAge: "6m",
      requiredClaims: ["exp", "iat"],
    });
    if (
      payload.repository_id !== "1317246650" ||
      payload.repository !== repo ||
      payload.ref !== "refs/heads/main" ||
      payload.workflow_ref !==
        repo + "/.github/workflows/mz-office.yml@refs/heads/main" ||
      !(
        payload.event_name === "schedule" ||
        payload.event_name === "workflow_dispatch" ||
        (payload.event_name === "push" && job === "research")
      )
    )
      return new Response(null, { status: 403 });
  } catch {
    return new Response(null, { status: 401 });
  }
  const result = await runOffice(job);
  return new Response(null, { status: result === "busy" ? 503 : 200 });
}
