import { db } from "@/lib/db";
import { getLimits } from "@/lib/limits";
import { isErrorCode } from "@/lib/messages";
import { fail, failFrom, getIpHash, getOrCreateDevice } from "@/lib/request";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 40) : "";
    const code = typeof body?.code === "string" ? body.code.trim().slice(0, 40) : "";
    if (!name) return fail("name_required", 400);
    if (body.consent !== true) return fail("consent_required", 400);

    const started = await db.startInterview({
      device: await getOrCreateDevice(),
      ipHash: getIpHash(request),
      name,
      code: code || null,
      limits: getLimits(),
    });
    if ("error" in started) {
      return fail(isErrorCode(started.error) ? started.error : "server_error", 403);
    }
    return Response.json(started);
  } catch (error) {
    return failFrom(error);
  }
}
