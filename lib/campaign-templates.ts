/**
 * Campaign templates: a saved starting point for new campaigns. A template
 * keeps what is tedious to retype (the messages, the email / follow / first
 * name steps, the delays, the public reply) and leaves out what belongs to one
 * campaign (the post, the keywords, the account). Links are kept only when the
 * template was saved with them. Client-safe.
 */

import { z } from "zod";
import type { StaticMessageKey } from "@/lib/i18n";

export const TEMPLATE_NAME_MAX = 60;
/** More than this is a sign of copy-paste, and keeps the picker readable. */
export const TEMPLATE_LIMIT = 30;

const text = (max = 1000) => z.string().max(max).default("");
const flag = (value = false) => z.boolean().default(value);

const settingsSchema = z.object({
  // Trigger options that are about how, not what.
  wholeWordMatch: flag(true),
  dmTriggerEnabled: flag(),
  // The public reply under the comment.
  publicReplyEnabled: flag(),
  publicReplySource: z.enum(["own", "library"]).default("library"),
  publicReplyMessages: z.array(z.string().max(1000)).max(10).default([]),
  refusedDmReplyEnabled: flag(true),
  refusedDmReplyMessage: text(),
  // The private conversation, in the order it is sent.
  openingDmEnabled: flag(),
  openingDmMessage: text(),
  openingDmButtonLabel: text(64),
  requireEmail: flag(),
  emailPromptMessage: text(),
  emailInvalidMessage: text(),
  crmWebhookUrl: text(2000),
  requireFollow: flag(),
  followPromptMessage: text(),
  followPromptButtonLabel: text(20),
  dmMessage: text(),
  linkButtonLabel: text(),
  secondaryButtonLabel: text(),
  askFirstName: flag(),
  firstNamePromptMessage: text(),
  firstNameThanksMessage: text(),
  followUpEnabled: flag(),
  followUpMessage: text(),
  followUpDelayMinutes: z.number().int().min(0).max(100_000).default(0),
  clickReminderEnabled: flag(),
  clickReminderMessage: text(),
  clickReminderDelayMinutes: z.number().int().min(1).max(100_000).default(60),
  // Only when saved with the links.
  links: z
    .array(z.object({ label: z.string().max(100).nullable().default(null), destinationUrl: z.string().max(2000) }))
    .max(2)
    .default([]),
});

export type TemplateSettings = z.infer<typeof settingsSchema>;

/** A blank campaign: applying it resets every field a template can set. */
export const DEFAULT_TEMPLATE_SETTINGS: TemplateSettings = settingsSchema.parse({});

/** Stored settings, read leniently so a template saved by an older version still opens. */
export function parseTemplateSettings(raw: unknown): TemplateSettings {
  const parsed = settingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : DEFAULT_TEMPLATE_SETTINGS;
}

export function cleanTemplateName(name: unknown): string {
  return typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, TEMPLATE_NAME_MAX) : "";
}

/** What a template contains, in the order the person receives it. */
export type TemplateHighlight = Extract<
  StaticMessageKey,
  | "Public reply"
  | "Opening message"
  | "Email"
  | "Follow check"
  | "First name"
  | "Follow-up"
  | "Click reminder"
  | "Link kept"
>;

export function templateHighlights(s: TemplateSettings): TemplateHighlight[] {
  const out: TemplateHighlight[] = [];
  if (s.publicReplyEnabled) out.push("Public reply");
  if (s.openingDmEnabled) out.push("Opening message");
  if (s.requireEmail) out.push("Email");
  if (s.requireFollow) out.push("Follow check");
  if (s.requireEmail && s.askFirstName) out.push("First name");
  if (s.followUpEnabled) out.push("Follow-up");
  if (s.clickReminderEnabled) out.push("Click reminder");
  if (s.links.length > 0) out.push("Link kept");
  return out;
}

/** A template as the screens receive it from the API. */
export type CampaignTemplateItem = {
  id: string;
  name: string;
  createdAt: string;
  settings: TemplateSettings;
  highlights: TemplateHighlight[];
};
