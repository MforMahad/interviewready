import { db } from "@/lib/db";
import { fail, failFrom, getDevice } from "@/lib/request";

export async function POST(request: Request) {
  try {
    const device = await getDevice();
    const type = (await request.json().catch(() => null))?.type;
    if (type !== "shared" && type !== "clicked_pay") return fail("bad_request", 400);
    if (device) await db.trackEvent(device, type);
    return new Response(null, { status: 204 });
  } catch (error) {
    return failFrom(error);
  }
}
