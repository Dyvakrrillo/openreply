import { prisma } from "@/lib/db/client";
import { TRACKED_LINK_ORDER } from "@/lib/tracking/link-order";
import {
  parseTemplateSettings,
  templateHighlights,
  type CampaignTemplateItem,
  type TemplateSettings,
} from "@/lib/campaign-templates";

type Row = { id: string; name: string; settings: unknown; createdAt: Date };

/** The shape the screens use: settings read leniently, plus what the template contains. */
export function presentTemplate(row: Row): CampaignTemplateItem {
  const settings = parseTemplateSettings(row.settings);
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    settings,
    highlights: templateHighlights(settings),
  };
}


/**
 * The settings of a stored campaign, shaped as a template. Built from the row
 * rather than from what the browser holds, like a duplicate, so unsaved edits
 * never leak in and nothing the form does not show is lost.
 */
export async function templateSettingsFromCampaign({
  automationId,
  workspaceId,
  keepLinks,
}: {
  automationId: string;
  workspaceId: string;
  keepLinks: boolean;
}): Promise<{ settings: TemplateSettings; campaignName: string } | null> {
  const c = await prisma.automation.findFirst({
    where: { id: automationId, workspaceId },
    include: { trackedLinks: { orderBy: TRACKED_LINK_ORDER } },
  });
  if (!c) return null;

  const links = c.trackedLinks.slice(0, 2);
  const settings = parseTemplateSettings({
    wholeWordMatch: c.wholeWordMatch,
    dmTriggerEnabled: c.dmTriggerEnabled,
    publicReplyEnabled: c.publicReplyEnabled,
    publicReplySource: c.publicReplySource,
    publicReplyMessages:
      c.publicReplyMessages.length > 0 ? c.publicReplyMessages : c.publicReplyMessage ? [c.publicReplyMessage] : [],
    refusedDmReplyEnabled: c.refusedDmReplyEnabled,
    refusedDmReplyMessage: c.refusedDmReplyMessage ?? "",
    openingDmEnabled: c.openingDmEnabled,
    openingDmMessage: c.openingDmMessage ?? "",
    openingDmButtonLabel: c.openingDmButtonLabel ?? "",
    requireEmail: c.requireEmail,
    emailPromptMessage: c.emailPromptMessage ?? "",
    emailInvalidMessage: c.emailInvalidMessage ?? "",
    crmWebhookUrl: c.crmWebhookUrl ?? "",
    requireFollow: c.requireFollow,
    followPromptMessage: c.followPromptMessage ?? "",
    followPromptButtonLabel: c.followPromptButtonLabel ?? "",
    dmMessage: c.dmMessage,
    linkButtonLabel: c.linkButtonLabel ?? "",
    secondaryButtonLabel: links[1]?.label ?? "",
    askFirstName: c.askFirstName,
    firstNamePromptMessage: c.firstNamePromptMessage ?? "",
    firstNameThanksMessage: c.firstNameThanksMessage ?? "",
    followUpEnabled: c.followUpEnabled,
    followUpMessage: c.followUpMessage ?? "",
    followUpDelayMinutes: c.followUpDelayMinutes ?? 0,
    clickReminderEnabled: c.clickReminderEnabled,
    clickReminderMessage: c.clickReminderMessage ?? "",
    clickReminderDelayMinutes: c.clickReminderDelayMinutes ?? 60,
    links: keepLinks
      ? links.map((l) => ({ label: l.label, destinationUrl: l.destinationUrl }))
      : [],
  });
  return { settings, campaignName: c.name };
}

export async function countTemplates(workspaceId: string) {
  return prisma.campaignTemplate.count({ where: { workspaceId } });
}
