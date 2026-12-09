/**
 * The campaign settings that stay in force in both editing modes: which posts
 * and words start it, and the public reply. Used by the campaign form and by
 * the trigger card of the path, so both save exactly the same fields.
 */

import type { StaticMessageKey } from "@/lib/i18n";
import { resolvePublicReplySource, type PublicReplySource } from "@/lib/reply-library";

export type TriggerScope = "specific" | "any" | "next";
export type MatchMode = "specific" | "any";

export type TriggerValue = {
  triggerScope: TriggerScope;
  postId: string | null;
  postUrl: string | null;
  matchMode: MatchMode;
  keywordText: string;
  wholeWordMatch: boolean;
  dmTriggerEnabled: boolean;
  publicReplyEnabled: boolean;
  /** "library" draws from the workspace's reply library. */
  publicReplySource: PublicReplySource;
  publicReplyMessages: string[];
  refusedDmReplyEnabled: boolean;
  /** Empty means the default wording. */
  refusedDmReplyMessage: string;
};

export type TriggerSource = {
  postId: string | null;
  postUrl: string | null;
  pendingNextReel: boolean;
  matchAnyPost: boolean;
  keywords: string[];
  matchAnyWord: boolean;
  wholeWordMatch?: boolean;
  dmTriggerEnabled?: boolean;
  publicReplyEnabled: boolean;
  publicReplyMessage: string | null;
  publicReplySource?: string | null;
  publicReplyMessages: string[];
  refusedDmReplyEnabled?: boolean;
  refusedDmReplyMessage?: string | null;
};

export function parseKeywords(text: string) {
  return text
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
}

export function triggerFromCampaign(c: TriggerSource): TriggerValue {
  return {
    triggerScope: c.matchAnyPost ? "any" : c.pendingNextReel ? "next" : "specific",
    postId: c.postId,
    postUrl: c.postUrl,
    matchMode: c.matchAnyWord ? "any" : "specific",
    keywordText: c.keywords.join(", "),
    wholeWordMatch: c.wholeWordMatch ?? true,
    dmTriggerEnabled: c.dmTriggerEnabled ?? false,
    publicReplyEnabled: c.publicReplyEnabled,
    publicReplySource: resolvePublicReplySource(c.publicReplySource),
    publicReplyMessages: c.publicReplyMessages?.length
      ? c.publicReplyMessages
      : c.publicReplyMessage
        ? [c.publicReplyMessage]
        : [""],
    refusedDmReplyEnabled: c.refusedDmReplyEnabled ?? true,
    refusedDmReplyMessage: c.refusedDmReplyMessage ?? "",
  };
}

/** The first thing missing before the trigger can be saved, if any. */
export function triggerProblem(v: TriggerValue): StaticMessageKey | null {
  if (v.triggerScope === "specific" && !v.postId) return "Pick a post or reel to trigger the campaign.";
  if (v.matchMode === "specific" && parseKeywords(v.keywordText).length === 0)
    return "Add at least one keyword, or switch to any word.";
  return null;
}

export function triggerPayload(v: TriggerValue) {
  const specific = v.triggerScope === "specific";
  return {
    postId: specific ? v.postId : null,
    postUrl: specific ? v.postUrl : null,
    matchAnyPost: v.triggerScope === "any",
    pendingNextReel: v.triggerScope === "next",
    matchAnyWord: v.matchMode === "any",
    keywords: v.matchMode === "any" ? [] : parseKeywords(v.keywordText),
    wholeWordMatch: v.wholeWordMatch,
    dmTriggerEnabled: v.dmTriggerEnabled,
    publicReplyEnabled: v.publicReplyEnabled,
    publicReplySource: v.publicReplySource,
    // Kept when the library is used, so switching back loses nothing.
    publicReplyMessages: v.publicReplyEnabled
      ? v.publicReplyMessages.map((m) => m.trim()).filter(Boolean)
      : [],
    refusedDmReplyEnabled: v.refusedDmReplyEnabled,
    refusedDmReplyMessage: v.refusedDmReplyMessage.trim() || null,
  };
}
