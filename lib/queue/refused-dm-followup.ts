/**
 * Second public reply for a refused private reply.
 *
 * Instagram refuses the private reply to some comments for good (code=100,
 * sub=2534025), after the public "check your DMs" reply is already up. The only
 * way left to reach that person is for them to write first, so one more public
 * reply asks them to send the campaign keyword in a direct message.
 */

import { prisma } from "@/lib/db/client";
import { MetaApiError } from "@/lib/meta/client";
import { sendCommentReply, type InstagramContext } from "@/lib/instagram/provider";
import { getRedisConnection } from "@/lib/queue/client";
import { renderRefusedDmReply } from "@/lib/campaigns/refused-dm-reply";
import { renderMessageWithTracking } from "@/lib/tracking/message";

const CLAIM_TTL_SECONDS = 30 * 24 * 60 * 60;

function isRefusedPrivateReply(error: unknown): boolean {
  return error instanceof MetaApiError && error.code === 100 && error.subcode === 2534025;
}

/** Never throws: the refusal itself must stay the error the worker records. */
export async function sendRefusedDmFollowUp({
  error,
  automation,
  context,
  commentId,
  commenterId,
  commenterName,
  postId,
  publicReplyPosted,
}: {
  error: unknown;
  automation: {
    id: string;
    keywords: string[];
    publicReplyEnabled: boolean;
    refusedDmReplyEnabled?: boolean;
    refusedDmReplyMessage?: string | null;
    dmTriggerEnabled: boolean;
    instagramAccount: { username?: string | null };
  };
  context: InstagramContext;
  commentId: string;
  commenterId: string;
  commenterName?: string | null;
  postId: string;
  // Without a first reply on the comment there is no promise to correct, and a
  // later retry of that reply would land after this one.
  publicReplyPosted: boolean;
}): Promise<void> {
  if (!isRefusedPrivateReply(error)) return;
  if (automation.refusedDmReplyEnabled === false) return;
  if (!automation.publicReplyEnabled || !automation.dmTriggerEnabled || !publicReplyPosted) return;
  const keyword = automation.keywords[0]?.trim().toUpperCase();
  if (!keyword) return;
  // This text contains the keyword: never answer the account's own comment.
  const ownUsername = automation.instagramAccount.username?.toLowerCase();
  if (ownUsername && commenterName?.toLowerCase() === ownUsername) return;

  const where = { automationId_commentId: { automationId: automation.id, commentId } };
  try {
    // Nothing to catch up when this campaign already reached the person (a
    // second comment is often refused), or when another campaign's unconfirmed
    // send may have used up the one private reply.
    const maybeDelivered = await prisma.dmLog.findFirst({
      where: {
        OR: [
          { automationId: automation.id, commenterId, status: "SENT" },
          { commentId, automationId: { not: automation.id }, dmDeliveryUnconfirmed: true },
        ],
      },
      select: { id: true },
    });
    if (maybeDelivered) return;

    // Claimed before sending, once per comment across campaigns and retries.
    const claimed = await getRedisConnection().set(
      `refused-dm-followup:${commentId}`,
      "1",
      "EX",
      CLAIM_TTL_SECONDS,
      "NX",
    );
    if (claimed !== "OK") return;

    await sendCommentReply({
      context,
      commentId,
      message: renderMessageWithTracking({
        message: renderRefusedDmReply(automation.refusedDmReplyMessage, keyword),
        commenterName,
        trackedLinks: [],
      }),
      postId,
    });
  } catch (followUpError) {
    const detail = followUpError instanceof Error ? followUpError.message : "Unknown error";
    console.error("[DM Worker] Follow-up reply after a refused DM failed:", detail);
    await prisma.dmLog
      .update({ where, data: { publicReplyError: `Follow-up reply after refused DM failed: ${detail}` } })
      .catch(() => {});
  }
}
