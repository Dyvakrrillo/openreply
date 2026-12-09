import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: { automation: { findFirst: vi.fn() }, campaignTemplate: { count: vi.fn() } },
}));
vi.mock("@/lib/db/client", () => ({ prisma: mockPrisma }));

import {
  DEFAULT_TEMPLATE_SETTINGS,
  TEMPLATE_NAME_MAX,
  cleanTemplateName,
  parseTemplateSettings,
  templateHighlights,
} from "@/lib/campaign-templates";
import { presentTemplate, templateSettingsFromCampaign } from "@/lib/campaign-templates-server";

describe("parseTemplateSettings", () => {
  it("fills everything missing, so an old or empty template still opens", () => {
    expect(parseTemplateSettings(null)).toEqual(DEFAULT_TEMPLATE_SETTINGS);
    expect(parseTemplateSettings({ dmMessage: "Salut" })).toMatchObject({
      dmMessage: "Salut",
      wholeWordMatch: true,
      publicReplySource: "library",
      clickReminderDelayMinutes: 60,
      links: [],
    });
  });

  it("falls back to a blank template when the stored value is unusable", () => {
    expect(parseTemplateSettings({ dmMessage: 42 })).toEqual(DEFAULT_TEMPLATE_SETTINGS);
    expect(parseTemplateSettings("nope")).toEqual(DEFAULT_TEMPLATE_SETTINGS);
  });

  it("never carries a post or keywords", () => {
    const parsed = parseTemplateSettings({ postId: "p1", keywords: ["LINK"], dmMessage: "x" });
    expect(parsed).not.toHaveProperty("postId");
    expect(parsed).not.toHaveProperty("keywords");
  });
});

describe("cleanTemplateName", () => {
  it("trims, collapses spaces and caps the length", () => {
    expect(cleanTemplateName("  Secret   Santa ")).toBe("Secret Santa");
    expect(cleanTemplateName("x".repeat(200))).toHaveLength(TEMPLATE_NAME_MAX);
    expect(cleanTemplateName(undefined)).toBe("");
  });
});

describe("templateHighlights", () => {
  it("lists what is on, in the order the person receives it", () => {
    const s = parseTemplateSettings({
      clickReminderEnabled: true,
      requireFollow: true,
      requireEmail: true,
      askFirstName: true,
      publicReplyEnabled: true,
      links: [{ label: null, destinationUrl: "https://example.com" }],
    });
    expect(templateHighlights(s)).toEqual([
      "Public reply",
      "Email",
      "Follow check",
      "First name",
      "Click reminder",
      "Link kept",
    ]);
  });

  it("does not count a first-name question without the email step", () => {
    expect(templateHighlights(parseTemplateSettings({ askFirstName: true }))).toEqual([]);
  });
});

describe("templateSettingsFromCampaign", () => {
  const campaign = {
    id: "a1",
    name: "Secret Santa",
    postId: "post_1",
    keywords: ["SANTA"],
    wholeWordMatch: true,
    dmTriggerEnabled: false,
    publicReplyEnabled: true,
    publicReplySource: "library",
    publicReplyMessages: [],
    publicReplyMessage: null,
    refusedDmReplyEnabled: true,
    refusedDmReplyMessage: null,
    openingDmEnabled: false,
    openingDmMessage: null,
    openingDmButtonLabel: null,
    requireEmail: true,
    emailPromptMessage: "Ton e-mail ?",
    emailInvalidMessage: null,
    crmWebhookUrl: "https://crm.example/hook",
    requireFollow: true,
    followPromptMessage: null,
    followPromptButtonLabel: "C'est fait",
    dmMessage: "Voici le lien",
    linkButtonLabel: "Ouvrir",
    askFirstName: true,
    firstNamePromptMessage: null,
    firstNameThanksMessage: null,
    followUpEnabled: false,
    followUpMessage: null,
    followUpDelayMinutes: 0,
    clickReminderEnabled: false,
    clickReminderMessage: null,
    clickReminderDelayMinutes: 60,
    trackedLinks: [
      { label: "Principal", destinationUrl: "https://example.com/a" },
      { label: "Bonus", destinationUrl: "https://example.com/b" },
    ],
  };

  beforeEach(() => {
    mockPrisma.automation.findFirst.mockReset().mockResolvedValue(campaign);
  });

  it("reads the stored campaign inside the workspace, and keeps the settings", async () => {
    const built = await templateSettingsFromCampaign({ automationId: "a1", workspaceId: "w1", keepLinks: false });
    expect(mockPrisma.automation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "a1", workspaceId: "w1" } })
    );
    expect(built?.settings).toMatchObject({
      requireEmail: true,
      emailPromptMessage: "Ton e-mail ?",
      crmWebhookUrl: "https://crm.example/hook",
      requireFollow: true,
      followPromptButtonLabel: "C'est fait",
      dmMessage: "Voici le lien",
      secondaryButtonLabel: "Bonus",
      publicReplySource: "library",
    });
  });

  it("leaves the post, the keywords and the links out by default", async () => {
    const built = await templateSettingsFromCampaign({ automationId: "a1", workspaceId: "w1", keepLinks: false });
    expect(built?.settings).not.toHaveProperty("postId");
    expect(built?.settings).not.toHaveProperty("keywords");
    expect(built?.settings.links).toEqual([]);
  });

  it("keeps the links, in order, when asked", async () => {
    const built = await templateSettingsFromCampaign({ automationId: "a1", workspaceId: "w1", keepLinks: true });
    expect(built?.settings.links).toEqual([
      { label: "Principal", destinationUrl: "https://example.com/a" },
      { label: "Bonus", destinationUrl: "https://example.com/b" },
    ]);
  });

  it("keeps a campaign's own public replies when it uses them", async () => {
    mockPrisma.automation.findFirst.mockResolvedValue({
      ...campaign,
      publicReplySource: "own",
      publicReplyMessages: [],
      publicReplyMessage: "Envoyé !",
    });
    const built = await templateSettingsFromCampaign({ automationId: "a1", workspaceId: "w1", keepLinks: false });
    expect(built?.settings.publicReplyMessages).toEqual(["Envoyé !"]);
  });

  it("returns null for a campaign that is not in the workspace", async () => {
    mockPrisma.automation.findFirst.mockResolvedValue(null);
    expect(await templateSettingsFromCampaign({ automationId: "x", workspaceId: "w1", keepLinks: false })).toBeNull();
  });
});

describe("presentTemplate", () => {
  it("returns the settings read leniently plus what the template contains", () => {
    const item = presentTemplate({
      id: "t1",
      name: "Santa",
      createdAt: new Date("2026-12-09T10:00:00Z"),
      settings: { requireEmail: true },
    });
    expect(item).toMatchObject({ id: "t1", name: "Santa", createdAt: "2026-12-09T10:00:00.000Z", highlights: ["Email"] });
  });
});
