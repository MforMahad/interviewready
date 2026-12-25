import { db } from "@/lib/db";
import { tokenCost } from "@/lib/limits";
import { fail, failFrom, getDevice, isUuid } from "@/lib/request";
import { scoreInterview } from "@/lib/score";

export const maxDuration = 90;

export async function POST(request: Request) {
  try {
    const device = await getDevice();
    const interview = (await request.json().catch(() => null))?.interviewId;
    if (!device || !isUuid(interview)) return fail("bad_request", 400);

    const claim = await db.claimScoring(interview, device);
    switch (claim.state) {
      case "finished":
        return claim.result ? Response.json(claim.result) : fail("bad_request", 410);
      case "busy":
        return fail("busy", 409, 5);
      case "expired":
        return fail("expired", 410);
      case "unclear":
        return fail("too_unclear", 422);
      case "failed":
        return fail("server_error", 500);
      case "ok":
        break;
      default:
        return fail("bad_request", 400);
    }

    try {
      const result = await scoreInterview(claim.answers, (usage) =>
        db.saveScoreUsage(
          interview,
          usage.inputTokens + usage.outputTokens,
          tokenCost(usage.inputTokens, usage.outputTokens),
        ),
      );
      await db.finishInterview(interview, result);
      return Response.json(result);
    } catch (error) {
      await db.releaseScoring(interview);
      throw error;
    }
  } catch (error) {
    return failFrom(error);
  }
}
