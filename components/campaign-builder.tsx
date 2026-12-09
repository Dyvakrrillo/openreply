"use client";

/**
 * Campaign Builder
 *
 * The simple campaign form: three numbered blocks on the left, in the order
 * things happen, and a live phone preview on the right. Used for creating and
 * editing a campaign. A campaign running on its steps has no form: it opens on
 * the steps screen instead.
 *
 * Turn 1 wires the fully-functional pieces: trigger scope (specific / any /
 * next post), match mode (specific words / any word), the opening + reveal DM
 * text, public reply, and the tracked link. Button-driven delivery and the
 * follow / email / follow-up steps arrive in later turns.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useMessageDefaults } from "@/components/use-message-defaults";
import { useReplyLibrary } from "@/components/use-reply-library";
import { useCampaignTemplates } from "@/components/use-campaign-templates";
import TemplatePicker from "@/components/campaign/template-picker";
import { DEFAULT_TEMPLATE_SETTINGS, type CampaignTemplateItem } from "@/lib/campaign-templates";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import CampaignPreview, { type PreviewTab } from "@/components/campaign-preview";
import { readCache, writeCache } from "@/lib/client-cache";
import {
  IMPORT_QUEUE_KEY,
  IMPORT_ACCOUNT_KEY,
  type ImportRow,
} from "@/lib/import-queue";
import CampaignHeader, { buttonClass } from "@/components/campaign/campaign-header";
import { Radio, StepCard, Toggle } from "@/components/campaign/controls";
import {
  parseKeywords,
  triggerFromCampaign,
  triggerPayload,
  triggerProblem,
  type TriggerSource,
  type TriggerValue,
} from "@/components/campaign/trigger";
import { PublicReplyFields, TriggerWhenFields } from "@/components/campaign/trigger-fields";

interface LoadedCampaign extends TriggerSource {
  id: string;
  name: string;
  dmMessage: string;
  openingDmEnabled: boolean;
  openingDmMessage: string | null;
  openingDmButtonLabel: string | null;
  linkButtonLabel: string | null;
  requireFollow: boolean;
  followPromptMessage: string | null;
  followPromptButtonLabel: string | null;
  followUpEnabled: boolean;
  followUpMessage: string | null;
  followUpDelayMinutes: number | null;
  clickReminderEnabled?: boolean;
  flow?: unknown;
  flowEnabled?: boolean;
  clickReminderMessage?: string | null;
  clickReminderDelayMinutes?: number | null;
  requireEmail?: boolean;
  emailPromptMessage?: string | null;
  emailInvalidMessage?: string | null;
  crmWebhookUrl?: string | null;
  askFirstName?: boolean;
  firstNamePromptMessage?: string | null;
  firstNameThanksMessage?: string | null;
  isActive: boolean;
  instagramAccountId: string;
  trackedLinks?: { destinationUrl: string; label?: string | null }[];
}

const EMPTY_TRIGGER: TriggerValue = {
  triggerScope: "specific",
  postId: null,
  postUrl: null,
  matchMode: "specific",
  keywordText: "",
  wholeWordMatch: true,
  dmTriggerEnabled: false,
  publicReplyEnabled: false,
  // New campaigns draw their public reply from the workspace library.
  publicReplySource: "library",
  publicReplyMessages: [""],
  refusedDmReplyEnabled: true,
  refusedDmReplyMessage: "",
};

interface CampaignBuilderProps {
  mode: "new" | "edit";
  campaignId?: string;
}

export default function CampaignBuilder({ mode, campaignId }: CampaignBuilderProps) {
  const { t } = useI18n();
  // Empty labels and texts mean "the workspace default" (Settings), shown as
  // placeholders and saved as that default.
  const { defaults } = useMessageDefaults();
  const replyLibrary = useReplyLibrary();
  const router = useRouter();

  const [loading, setLoading] = useState(mode === "edit");
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);

  const [trigger, setTrigger] = useState<TriggerValue>(EMPTY_TRIGGER);
  const [postThumb, setPostThumb] = useState<string | null>(null);
  const [postCaption, setPostCaption] = useState("");
  const { triggerScope, postId, dmTriggerEnabled, publicReplyEnabled, publicReplyMessages } = trigger;

  function changeTrigger(patch: Partial<TriggerValue>) {
    setTrigger((v) => ({ ...v, ...patch }));
  }

  // Post IDs already tied to another automation on this account, so the picker
  // can flag them and the user knows not to double-assign. Maps postId ->
  // the campaign name using it (for the tooltip).
  const [usedPosts, setUsedPosts] = useState<Record<string, string>>({});

  const [openingDmEnabled, setOpeningDmEnabled] = useState(false);
  const [openingDmMessage, setOpeningDmMessage] = useState("");
  const [openingDmButtonLabel, setOpeningDmButtonLabel] = useState("");

  const [dmMessage, setDmMessage] = useState("");
  const [linkOpen, setLinkOpen] = useState(false);
  const [trackedDestinationUrl, setTrackedDestinationUrl] = useState("");
  const [linkButtonLabel, setLinkButtonLabel] = useState("");
  const [secondLinkOpen, setSecondLinkOpen] = useState(false);
  const [secondaryDestinationUrl, setSecondaryDestinationUrl] = useState("");
  const [secondaryButtonLabel, setSecondaryButtonLabel] = useState("");
  const [requireFollow, setRequireFollow] = useState(false);
  const [followPromptMessage, setFollowPromptMessage] = useState("");
  const [followPromptButtonLabel, setFollowPromptButtonLabel] =
    useState("");
  const [followUpEnabled, setFollowUpEnabled] = useState(false);
  const [followUpMessage, setFollowUpMessage] = useState("");
  const [followUpDelayMinutes, setFollowUpDelayMinutes] = useState(0);
  const [clickReminderEnabled, setClickReminderEnabled] = useState(false);
  const [flowEnabled, setFlowEnabled] = useState(false);
  const [hasDraftFlow, setHasDraftFlow] = useState(false);
  const [clickReminderMessage, setClickReminderMessage] = useState("");
  const [clickReminderDelayMinutes, setClickReminderDelayMinutes] = useState(60);
  const [requireEmail, setRequireEmail] = useState(false);
  const [emailPromptMessage, setEmailPromptMessage] = useState("");
  const [emailInvalidMessage, setEmailInvalidMessage] = useState("");
  const [crmWebhookUrl, setCrmWebhookUrl] = useState("");
  const [askFirstName, setAskFirstName] = useState(false);
  const [firstNamePromptMessage, setFirstNamePromptMessage] = useState("");
  const [firstNameThanksMessage, setFirstNameThanksMessage] = useState("");

  // How a new campaign is built. Choosing the steps only asks for the trigger
  // and the first message here; the rest is added on the steps screen.
  const [kind, setKind] = useState<"form" | "steps">("form");

  // A saved template this new campaign started from (null: a blank one).
  const { templates, loaded: templatesLoaded } = useCampaignTemplates();
  const [template, setTemplate] = useState<CampaignTemplateItem | null>(null);

  const [previewTab, setPreviewTab] = useState<PreviewTab>("dm");

  // CSV import queue. When present, each save advances to the next row instead
  // of returning to the campaigns list.
  const [importQueue, setImportQueue] = useState<ImportRow[] | null>(null);
  const [importTotal, setImportTotal] = useState(0);

  const keywords = useMemo(() => parseKeywords(trigger.keywordText), [trigger.keywordText]);

  // Fetch the connected account's real avatar for the preview (cache-first so
  // it shows instantly on a return visit instead of a blank circle).
  useEffect(() => {
    if (!selectedAccountId) return;
    let cancelled = false;
    const cacheKey = `ig-avatar:${selectedAccountId}`;
    const cached = readCache<string | null>(cacheKey, 30 * 60 * 1000);
    // Hydrating state from cache is a legitimate effect use here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (cached.data !== null) setAvatarUrl(cached.data);

    const params = new URLSearchParams({ instagramAccountId: selectedAccountId });
    fetch(`/api/instagram/profile?${params}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const url = d.success ? d.data.profilePictureUrl ?? null : null;
        setAvatarUrl(url);
        writeCache(cacheKey, url);
      })
      .catch(() => {
        if (!cancelled && cached.data === null) setAvatarUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAccountId]);

  // Load accounts (both modes need them for the preview username + selector).
  useEffect(() => {
    fetch("/api/dashboard/stats")
      .then((r) => r.json())
      .then((payload) => {
        if (!payload.success) return;
        const next: AccountOption[] = payload.data.instagramAccounts ?? [];
        setAccounts(next);
        setSelectedAccountId(
          (prev) => prev || payload.data.selectedInstagramAccountId || next[0]?.id || ""
        );
      })
      .catch(() => setAccounts([]));
  }, []);

  // Prefill when editing.
  useEffect(() => {
    if (mode !== "edit" || !campaignId) return;
    fetch("/api/automations", { cache: "no-store" })
      .then((r) => r.json())
      .then((payload) => {
        if (!payload.success) return setNotFound(true);
        const c = (payload.data as LoadedCampaign[]).find((x) => x.id === campaignId);
        if (!c) return setNotFound(true);
        // One editing screen per campaign: running on its steps, it opens there.
        if (c.flowEnabled) {
          setFlowEnabled(true);
          router.replace(`/campaigns/${c.id}/flow`);
          return;
        }
        setHasDraftFlow(Boolean(c.flow));
        setName(c.name);
        setSelectedAccountId(c.instagramAccountId);
        setTrigger(triggerFromCampaign(c));
        setOpeningDmEnabled(c.openingDmEnabled);
        setOpeningDmMessage(c.openingDmMessage ?? "");
        setOpeningDmButtonLabel(c.openingDmButtonLabel ?? "");
        setDmMessage(c.dmMessage);
        setLinkButtonLabel(c.linkButtonLabel ?? "");
        setIsActive(c.isActive);
        const link = c.trackedLinks?.[0]?.destinationUrl ?? "";
        setTrackedDestinationUrl(link);
        setLinkOpen(Boolean(link));
        const secondLink = c.trackedLinks?.[1];
        setSecondaryDestinationUrl(secondLink?.destinationUrl ?? "");
        setSecondaryButtonLabel(secondLink?.label ?? "");
        setSecondLinkOpen(Boolean(secondLink?.destinationUrl));
        setRequireFollow(c.requireFollow ?? false);
        setFollowPromptMessage(c.followPromptMessage ?? "");
        setFollowPromptButtonLabel(
          c.followPromptButtonLabel ?? ""
        );
        setFollowUpEnabled(c.followUpEnabled ?? false);
        setFollowUpMessage(c.followUpMessage ?? "");
        setFollowUpDelayMinutes(c.followUpDelayMinutes ?? 0);
        setClickReminderEnabled(c.clickReminderEnabled ?? false);
        setClickReminderMessage(c.clickReminderMessage ?? "");
        setClickReminderDelayMinutes(c.clickReminderDelayMinutes ?? 60);
        setRequireEmail(c.requireEmail ?? false);
        setEmailPromptMessage(c.emailPromptMessage ?? "");
        setEmailInvalidMessage(c.emailInvalidMessage ?? "");
        setCrmWebhookUrl(c.crmWebhookUrl ?? "");
        setAskFirstName(c.askFirstName ?? false);
        setFirstNamePromptMessage(c.firstNamePromptMessage ?? "");
        setFirstNameThanksMessage(c.firstNameThanksMessage ?? "");
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [mode, campaignId, router]);

  // Track which posts on the selected account are already assigned to an
  // automation, so the picker can highlight them. The campaign being edited is
  // excluded — its own post should read as selected, not "taken".
  useEffect(() => {
    if (!selectedAccountId) return;
    let cancelled = false;
    fetch("/api/automations", { cache: "no-store" })
      .then((r) => r.json())
      .then((payload) => {
        if (cancelled || !payload.success) return;
        const map: Record<string, string> = {};
        for (const a of payload.data as LoadedCampaign[]) {
          if (!a.postId) continue;
          if (a.instagramAccountId !== selectedAccountId) continue;
          if (mode === "edit" && a.id === campaignId) continue;
          map[a.postId] = a.name;
        }
        setUsedPosts(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedAccountId, mode, campaignId]);

  // Fill everything a template carries; the post, keywords and account stay as
  // they are. Choosing "blank" puts every one of those fields back to empty.
  function applyTemplate(next: CampaignTemplateItem | null) {
    if (next?.id === template?.id) return;
    const t0 = next ? next.settings : DEFAULT_TEMPLATE_SETTINGS;
    setTemplate(next);
    if (next) setKind("form");
    changeTrigger({
      wholeWordMatch: t0.wholeWordMatch,
      dmTriggerEnabled: t0.dmTriggerEnabled,
      publicReplyEnabled: t0.publicReplyEnabled,
      publicReplySource: t0.publicReplySource,
      publicReplyMessages: t0.publicReplyMessages.length ? t0.publicReplyMessages : [""],
      refusedDmReplyEnabled: t0.refusedDmReplyEnabled,
      refusedDmReplyMessage: t0.refusedDmReplyMessage,
    });
    setOpeningDmEnabled(t0.openingDmEnabled);
    setOpeningDmMessage(t0.openingDmMessage);
    setOpeningDmButtonLabel(t0.openingDmButtonLabel);
    setRequireEmail(t0.requireEmail);
    setEmailPromptMessage(t0.emailPromptMessage);
    setEmailInvalidMessage(t0.emailInvalidMessage);
    setCrmWebhookUrl(t0.crmWebhookUrl);
    setRequireFollow(t0.requireFollow);
    setFollowPromptMessage(t0.followPromptMessage);
    setFollowPromptButtonLabel(t0.followPromptButtonLabel);
    setDmMessage(t0.dmMessage);
    const [link, secondLink] = t0.links;
    setTrackedDestinationUrl(link?.destinationUrl ?? "");
    setLinkOpen(Boolean(link));
    setLinkButtonLabel(t0.linkButtonLabel);
    setSecondaryDestinationUrl(secondLink?.destinationUrl ?? "");
    setSecondaryButtonLabel(t0.secondaryButtonLabel);
    setSecondLinkOpen(Boolean(secondLink));
    setAskFirstName(t0.askFirstName);
    setFirstNamePromptMessage(t0.firstNamePromptMessage);
    setFirstNameThanksMessage(t0.firstNameThanksMessage);
    setFollowUpEnabled(t0.followUpEnabled);
    setFollowUpMessage(t0.followUpMessage);
    setFollowUpDelayMinutes(t0.followUpDelayMinutes);
    setClickReminderEnabled(t0.clickReminderEnabled);
    setClickReminderMessage(t0.clickReminderMessage);
    setClickReminderDelayMinutes(t0.clickReminderDelayMinutes);
    setError(null);
  }

  // "Create a campaign from it" (after saving a template) lands here with the
  // template in the address: apply it once, then tidy the address.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (mode !== "new" || !templatesLoaded) return;
    const wanted = new URLSearchParams(window.location.search).get("template");
    if (!wanted) return;
    const found = templates.find((x) => x.id === wanted);
    if (found) applyTemplate(found);
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, templatesLoaded]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Prefill the editable fields from one queued import row. The reel is left
  // unset so the user picks it per row.
  function prefillFromRow(row: ImportRow) {
    setName(row.name ?? "");
    setTrigger((v) => ({
      ...v,
      triggerScope: "specific",
      postId: null,
      postUrl: null,
      matchMode: "specific",
      keywordText: (row.keywords ?? []).join(", "),
      publicReplyEnabled: Boolean(row.publicReply),
      publicReplySource: "own",
      publicReplyMessages: row.publicReply ? [row.publicReply] : [""],
    }));
    setPostThumb(null);
    setPostCaption("");
    setDmMessage(row.dmMessage ?? "");
    const hasOpening = Boolean(row.openingDmMessage);
    setOpeningDmEnabled(hasOpening);
    setOpeningDmMessage(row.openingDmMessage ?? "");
    setOpeningDmButtonLabel(
      row.openingDmButtonLabel || (hasOpening ? "Send link" : "")
    );
    const link = row.trackedUrl ?? "";
    setTrackedDestinationUrl(link);
    setLinkOpen(Boolean(link));
    setError(null);
  }

  // Pick up a staged CSV import (new mode only) and prefill the first row.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (mode !== "new") return;
    try {
      const raw = window.localStorage.getItem(IMPORT_QUEUE_KEY);
      const acct = window.localStorage.getItem(IMPORT_ACCOUNT_KEY);
      if (!raw) return;
      const queue = JSON.parse(raw) as ImportRow[];
      if (!Array.isArray(queue) || queue.length === 0) return;
      setImportQueue(queue);
      setImportTotal(queue.length);
      if (acct) setSelectedAccountId(acct);
      prefillFromRow(queue[0]);
    } catch {
      // ignore a malformed queue
    }
  }, [mode]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // A CSV import fills the simple form row after row, so it offers no choice.
  const asSteps = mode === "new" && !importQueue && kind === "steps";

  const username =
    accounts.find((a) => a.id === selectedAccountId)?.username ?? "yourbrand";

  function handlePostSelect(
    id: string,
    url?: string,
    thumb?: string,
    caption?: string
  ) {
    changeTrigger({ postId: id, postUrl: url ?? null });
    setPostThumb(thumb ?? null);
    setPostCaption(caption ?? "");
  }

  function ensureLinkToken() {
    setDmMessage((cur) => (cur.includes("{link}") ? cur : `${cur.trim()} {link}`.trim()));
  }

  async function handleSubmit(activeValue: boolean) {
    setError(null);

    if (!selectedAccountId) return setError(t("Connect an Instagram account first."));
    const problem = triggerProblem(trigger);
    if (problem) return setError(t(problem));
    if (!dmMessage.trim()) return setError(t("Add the DM with the link."));
    if (!asSteps && clickReminderEnabled && !clickReminderMessage.trim())
      return setError(t("Add the reminder message, or turn the reminder off."));
    if (!asSteps && openingDmEnabled && (!openingDmMessage.trim() || !openingDmButtonLabel.trim()))
      return setError(t("Your opening DM needs a message and a button label."));
    if (!asSteps && requireEmail && crmWebhookUrl.trim() && !/^https:\/\/\S+$/.test(crmWebhookUrl.trim()))
      return setError(t("The CRM webhook URL must start with https://."));

    setSaving(true);

    const payload = {
      name: name.trim() || `Campaign for @${username}`,
      instagramAccountId: selectedAccountId,
      ...triggerPayload(trigger),
      dmMessage,
      openingDmEnabled,
      openingDmMessage: openingDmEnabled ? openingDmMessage : null,
      openingDmButtonLabel: openingDmEnabled ? openingDmButtonLabel : null,
      trackedDestinationUrl: trackedDestinationUrl.trim() || "",
      linkButtonLabel: linkButtonLabel.trim() || defaults.linkButton,
      secondaryDestinationUrl: secondaryDestinationUrl.trim() || "",
      secondaryButtonLabel: secondaryButtonLabel.trim() || defaults.linkButton,
      requireFollow,
      followPromptMessage: requireFollow ? followPromptMessage.trim() : "",
      followPromptButtonLabel: requireFollow
        ? followPromptButtonLabel.trim() || defaults.followButton
        : "",
      followUpEnabled,
      followUpMessage: followUpEnabled ? followUpMessage.trim() : "",
      followUpDelayMinutes: followUpEnabled ? followUpDelayMinutes : 0,
      clickReminderEnabled,
      clickReminderMessage: clickReminderEnabled ? clickReminderMessage.trim() : "",
      clickReminderDelayMinutes,
      requireEmail,
      emailPromptMessage: requireEmail ? emailPromptMessage.trim() : "",
      emailInvalidMessage: requireEmail ? emailInvalidMessage.trim() : "",
      crmWebhookUrl: requireEmail ? crmWebhookUrl.trim() : "",
      askFirstName: requireEmail && askFirstName,
      firstNamePromptMessage: requireEmail && askFirstName ? firstNamePromptMessage.trim() : "",
      firstNameThanksMessage: requireEmail && askFirstName ? firstNameThanksMessage.trim() : "",
      isActive: activeValue,
      // Options hidden by the steps choice must not slip into the campaign.
      ...(asSteps
        ? {
            openingDmEnabled: false,
            openingDmMessage: null,
            openingDmButtonLabel: null,
            requireFollow: false,
            followPromptMessage: "",
            followPromptButtonLabel: "",
            followUpEnabled: false,
            followUpMessage: "",
            followUpDelayMinutes: 0,
            clickReminderEnabled: false,
            clickReminderMessage: "",
            requireEmail: false,
            emailPromptMessage: "",
            emailInvalidMessage: "",
            crmWebhookUrl: "",
            askFirstName: false,
            firstNamePromptMessage: "",
            firstNameThanksMessage: "",
          }
        : {}),
    };

    try {
      const res =
        mode === "new"
          ? await fetch("/api/automations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            })
          : await fetch(`/api/automations?id=${campaignId}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
      const data = await res.json();
      if (data.success) {
        if (asSteps) {
          router.push(`/campaigns/${data.data.id}/flow?created=1`);
          router.refresh();
          return;
        }
        // The post we just assigned is now in use. Reflect it immediately so
        // the picker flags it on the next imported row — the fetch that builds
        // this map doesn't re-run while the builder stays mounted through the
        // import queue.
        if (triggerScope === "specific" && postId) {
          const assignedPostId = postId;
          setUsedPosts((prev) => ({ ...prev, [assignedPostId]: payload.name }));
        }
        // Importing: advance to the next queued row instead of leaving.
        if (importQueue && importQueue.length > 1) {
          const remaining = importQueue.slice(1);
          try {
            window.localStorage.setItem(
              IMPORT_QUEUE_KEY,
              JSON.stringify(remaining)
            );
          } catch {
            // ignore
          }
          setImportQueue(remaining);
          prefillFromRow(remaining[0]);
          setSaving(false);
          if (typeof window !== "undefined") window.scrollTo({ top: 0 });
          return;
        }
        if (importQueue) {
          try {
            window.localStorage.removeItem(IMPORT_QUEUE_KEY);
            window.localStorage.removeItem(IMPORT_ACCOUNT_KEY);
          } catch {
            // ignore
          }
        }
        // refresh() busts the router cache so the list reflects the save
        // instead of landing on a stale (empty) campaigns page.
        router.push("/campaigns");
        router.refresh();
      } else {
        // Surface the specific field that failed validation instead of a
        // generic "Invalid input".
        const fieldErrors = data.details?.fieldErrors as
          | Record<string, string[]>
          | undefined;
        const firstField = fieldErrors && Object.keys(fieldErrors)[0];
        setError(
          firstField
            ? `${firstField}: ${fieldErrors[firstField][0]}`
            : data.error ?? t("Failed to save campaign")
        );
        if (typeof window !== "undefined")
          window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      setError(t("Failed to save campaign"));
    } finally {
      setSaving(false);
    }
  }

  // Skip the current imported row without saving a campaign for it, advancing
  // to the next one (or finishing the import if it was the last).
  function skipRow() {
    if (!importQueue) return;
    setError(null);
    if (importQueue.length > 1) {
      const remaining = importQueue.slice(1);
      try {
        window.localStorage.setItem(IMPORT_QUEUE_KEY, JSON.stringify(remaining));
      } catch {
        // ignore
      }
      setImportQueue(remaining);
      prefillFromRow(remaining[0]);
      if (typeof window !== "undefined") window.scrollTo({ top: 0 });
      return;
    }
    // Last row skipped — finish the import.
    try {
      window.localStorage.removeItem(IMPORT_QUEUE_KEY);
      window.localStorage.removeItem(IMPORT_ACCOUNT_KEY);
    } catch {
      // ignore
    }
    router.push("/campaigns");
    router.refresh();
  }

  if (loading || flowEnabled) {
    return <div className="panel h-64 rounded" />;
  }

  if (notFound) {
    return (
      <div className="panel rounded p-8 text-center">
        <p className="text-sm text-muted">{t("Campaign not found.")}</p>
        <button
          onClick={() => router.push("/campaigns")}
          className="mt-4 rounded border border-border px-4 py-2 text-sm text-muted hover:text-foreground"
        >
          {t("Back to campaigns")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {importQueue && (
        <div className="rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm">
          <span className="font-bold text-foreground">
            {t("Importing {current} of {total}.", { current: importTotal - importQueue.length + 1, total: importTotal })}
          </span>{" "}
          <span className="text-muted">
            {t("Fields are prefilled from your CSV. Pick the reel, edit anything, and save to load the next one — or Skip if you don’t want this one.")}
          </span>
        </div>
      )}

      {mode === "edit" && campaignId ? (
        <CampaignHeader
          campaignId={campaignId}
          name={name || t("Untitled campaign")}
          isActive={isActive}
          path={false}
          tab="edit"
          actions={
            <>
              <button type="button" onClick={() => handleSubmit(!isActive)} disabled={saving} className={buttonClass.secondary}>
                {isActive ? t("Stop") : t("Go Live")}
              </button>
              <button type="button" onClick={() => handleSubmit(isActive)} disabled={saving} className={buttonClass.primary}>
                {saving ? t("Saving…") : t("Save changes")}
              </button>
            </>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <h2 className="text-xl font-extrabold text-foreground">{t("New campaign")}</h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {importQueue && (
              <button type="button" onClick={skipRow} disabled={saving} className={buttonClass.secondary}>
                {importQueue.length > 1 ? t("Skip") : t("Skip & finish")}
              </button>
            )}
            {asSteps ? (
              // Always created paused: nothing goes out while the steps are built.
              <button type="button" onClick={() => handleSubmit(false)} disabled={saving} className={buttonClass.primary}>
                {saving ? t("Saving…") : t("Create and open the steps")}
              </button>
            ) : (
              <>
                <button type="button" onClick={() => handleSubmit(false)} disabled={saving} className={buttonClass.secondary}>
                  {t("Save as draft")}
                </button>
                <button type="button" onClick={() => handleSubmit(true)} disabled={saving} className={buttonClass.primary}>
                  {saving ? t("Saving…") : t("Go Live")}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {mode === "new" && !importQueue && (
        <TemplatePicker templates={templates} loaded={templatesLoaded} selectedId={template?.id ?? null} onSelect={applyTemplate} />
      )}

      {template && (
        <div role="status" className="rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm text-foreground">
          {t("Template “{name}” applied. The messages and options are filled in: pick the post and the keywords, then check the rest.", { name: template.name })}
        </div>
      )}

      {mode === "new" && !importQueue && !template && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-foreground">{t("How do you want to build it?")}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Radio checked={kind === "form"} onSelect={() => setKind("form")}>
              <span className="block font-extrabold">{t("Simple form")}</span>
              <span className="block text-xs font-normal text-muted">{t("A comment, then a message with a link.")}</span>
            </Radio>
            <Radio checked={kind === "steps"} onSelect={() => setKind("steps")}>
              <span className="block font-extrabold">{t("Path")}</span>
              <span className="block text-xs font-normal text-muted">{t("Several steps, with waits and conditions.")}</span>
            </Radio>
          </div>
          {asSteps && (
            <p className="text-sm text-muted">
              {t("Fill in the trigger and the first message. The campaign is created paused, then you add the other steps.")}
            </p>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-error/20 bg-error/10 p-3 text-sm font-semibold text-error">
          {error}
        </div>
      )}

      {/* min-w-0 on the cells: a grid item defaults to min-width:auto, so a
          long string widens the whole page instead of wrapping. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-10">
      {/* Left: controls */}
      <div className="min-w-0 space-y-4">
        <div className="panel space-y-3 border p-4 sm:p-5">
          <label className="block text-sm font-bold text-foreground">
            {t("Campaign name")}{" "}
            <span className="font-normal text-muted">{t("(optional)")}</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("e.g. YC referral")}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-normal text-foreground placeholder:text-zinc-500 focus:border-accent focus:outline-none"
              maxLength={100}
            />
          </label>
          {accounts.length > 1 && (
            <AccountSelect
              accounts={accounts}
              value={selectedAccountId}
              onChange={(id) => {
                setSelectedAccountId(id);
                changeTrigger({ postId: null, postUrl: null });
                setPostThumb(null);
              }}
              includeAll={false}
              label={t("Instagram account")}
            />
          )}
        </div>

        <StepCard number={1} title={t("Someone comments")}>
          <TriggerWhenFields
            value={trigger}
            onChange={changeTrigger}
            accountId={selectedAccountId}
            usedPosts={usedPosts}
            onSelectPost={handlePostSelect}
          />
        </StepCard>

        <StepCard number={2} title={t("I reply under the post")}>
          <PublicReplyFields value={trigger} onChange={changeTrigger} />
        </StepCard>

        <StepCard number={3} title={t("I send in private")}>
        {!asSteps && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-foreground">{t("They will get")}</h3>
          <div className="rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground">{t("an opening DM")}</span>
              <Toggle
                on={openingDmEnabled}
                onToggle={() => setOpeningDmEnabled(!openingDmEnabled)}
              />
            </div>
            {openingDmEnabled && (
              <div className="mt-3 space-y-2">
                <textarea
                  value={openingDmMessage}
                  onChange={(e) => setOpeningDmMessage(e.target.value)}
                  placeholder={t("Hey there! I'm so happy you're here 😊")}
                  rows={3}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none resize-none"
                  maxLength={1000}
                />
                <input
                  value={openingDmButtonLabel}
                  onChange={(e) => setOpeningDmButtonLabel(e.target.value)}
                  placeholder={t("Send me the link")}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none"
                  maxLength={64}
                />
              </div>
            )}
          </div>
          <div className="mt-3 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground">
                {t("a follow requirement first")}
              </span>
              <Toggle
                on={requireFollow}
                onToggle={() => setRequireFollow(!requireFollow)}
              />
            </div>
            {requireFollow && (
              <div className="mt-3 space-y-2">
                <textarea
                  value={followPromptMessage}
                  onChange={(e) => setFollowPromptMessage(e.target.value)}
                  placeholder={defaults.followPrompt}
                  rows={3}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none resize-none"
                  maxLength={1000}
                />
                <input
                  value={followPromptButtonLabel}
                  onChange={(e) => setFollowPromptButtonLabel(e.target.value)}
                  placeholder={defaults.followButton}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none"
                  maxLength={20}
                />
                <p className="text-xs text-muted">
                  {t("We send the link only after they tap the button and Instagram confirms the follow. If it can't be verified, we send it anyway.")}
                </p>
              </div>
            )}
          </div>
          <div className="mt-3 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground">
                {t("an email address first")}
              </span>
              <Toggle
                on={requireEmail}
                onToggle={() => setRequireEmail(!requireEmail)}
              />
            </div>
            {requireEmail && (
              <div className="mt-3 space-y-2">
                <textarea
                  value={emailPromptMessage}
                  onChange={(e) => setEmailPromptMessage(e.target.value)}
                  placeholder={defaults.emailPrompt}
                  rows={3}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none resize-none"
                  maxLength={1000}
                />
                <textarea
                  value={emailInvalidMessage}
                  onChange={(e) => setEmailInvalidMessage(e.target.value)}
                  placeholder={defaults.emailInvalid}
                  rows={2}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none resize-none"
                  maxLength={1000}
                />
                <input
                  value={crmWebhookUrl}
                  onChange={(e) => setCrmWebhookUrl(e.target.value)}
                  placeholder={t("CRM webhook URL (e.g. FluentCRM incoming webhook)")}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none"
                  maxLength={2000}
                />
                <div className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-foreground">
                      {t("then ask their first name")}
                    </span>
                    <Toggle on={askFirstName} onToggle={() => setAskFirstName(!askFirstName)} />
                  </div>
                  {askFirstName && (
                    <div className="mt-3 space-y-2">
                      <textarea
                        value={firstNamePromptMessage}
                        onChange={(e) => setFirstNamePromptMessage(e.target.value)}
                        placeholder={defaults.firstNamePrompt}
                        rows={2}
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none resize-none"
                        maxLength={1000}
                      />
                      <input
                        value={firstNameThanksMessage}
                        onChange={(e) => setFirstNameThanksMessage(e.target.value)}
                        placeholder={defaults.firstNameThanks}
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none"
                        maxLength={1000}
                      />
                      <p className="text-xs text-muted">
                        {t("Asked once per person, right after the link. Their answer is sent to the CRM as first_name. {name} is replaced by the first name.", { name: "{name}" })}
                      </p>
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted">
                  {t("We ask for their email in the DM and send the link once they type it. Someone who already gave this account their email gets the link right away. Each address is posted to the CRM webhook, which picks the list and tags. Needs the messages webhook field.")}
                </p>
              </div>
            )}
          </div>
        </div>
        )}

        <div>
          <h3 className="mb-2 text-sm font-bold text-foreground">{asSteps ? t("First message") : t("And then, they will get")}</h3>
          <div className="rounded-lg border border-border p-3 space-y-2">
            <span className="text-sm text-foreground">{t("a DM with a link")}</span>
            <textarea
              value={dmMessage}
              onChange={(e) => setDmMessage(e.target.value)}
              placeholder={t("Write a message")}
              rows={3}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none resize-none"
              maxLength={1000}
            />
            {linkOpen ? (
              <div className="space-y-2">
                <input
                  value={trackedDestinationUrl}
                  onChange={(e) => setTrackedDestinationUrl(e.target.value)}
                  onBlur={ensureLinkToken}
                  placeholder="https://yourlink.com/offer"
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none"
                />
                <input
                  value={linkButtonLabel}
                  onChange={(e) => setLinkButtonLabel(e.target.value)}
                  placeholder={defaults.linkButton}
                  maxLength={20}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none"
                />
                {secondLinkOpen ? (
                  <div className="space-y-2 border-t border-border pt-2">
                    <input
                      value={secondaryDestinationUrl}
                      onChange={(e) => setSecondaryDestinationUrl(e.target.value)}
                      placeholder="https://yourlink.com/second"
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none"
                    />
                    <input
                      value={secondaryButtonLabel}
                      onChange={(e) => setSecondaryButtonLabel(e.target.value)}
                      placeholder={t("Second button label")}
                      maxLength={20}
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSecondLinkOpen(true)}
                    className="w-full rounded-lg border border-border py-2 text-sm text-muted hover:text-foreground"
                  >
                    {t("+ Add A Second Link")}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLinkOpen(true)}
                className="w-full rounded-lg border border-border py-2 text-sm text-muted hover:text-foreground"
              >
                {t("+ Add A Link")}
              </button>
            )}
            <p className="text-xs text-muted">
              {"{link}"} {t("inserts the tracked link;")} {"{username}"} {t("personalizes.")} {t("{name} shows their first name when known.", { name: "{name}" })}
            </p>
          </div>
          {!asSteps && (
          <>
          <div className="mt-3 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground">
                {t("a follow-up thank-you message")}
              </span>
              <Toggle
                on={followUpEnabled}
                onToggle={() => setFollowUpEnabled(!followUpEnabled)}
              />
            </div>
            {followUpEnabled && (
              <div className="mt-3 space-y-2">
                <textarea
                  value={followUpMessage}
                  onChange={(e) => setFollowUpMessage(e.target.value)}
                  placeholder={t("Btw just wanted to say thanks for following me, I appreciate the support 🙌")}
                  rows={3}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none resize-none"
                  maxLength={1000}
                />
                <div className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                  <span className="text-xs text-muted">{t("Send it")}</span>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={followUpDelayMinutes}
                    onChange={(e) =>
                      setFollowUpDelayMinutes(
                        Math.max(0, Math.min(1440, Math.floor(Number(e.target.value) || 0)))
                      )
                    }
                    className="w-20 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-foreground focus:border-accent/40 focus:outline-none"
                  />
                  <span className="text-xs text-muted">
                    {t("minutes after the link")}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {followUpDelayMinutes > 0
                    ? t("Sent {minutes} min after they tap through.", { minutes: followUpDelayMinutes })
                    : t("Sent right after they tap through.")}
                  {" {username}"} {t("personalizes it. Max 24 hours, to stay inside Instagram's messaging window.")}
                </p>
              </div>
            )}
          </div>
          <div className="mt-3 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-foreground">
                {t("a reminder if they haven't clicked the link")}
              </span>
              <Toggle
                on={clickReminderEnabled}
                onToggle={() => setClickReminderEnabled(!clickReminderEnabled)}
              />
            </div>
            {clickReminderEnabled && (
              <div className="mt-3 space-y-2">
                <textarea
                  value={clickReminderMessage}
                  onChange={(e) => setClickReminderMessage(e.target.value)}
                  placeholder={t("Psst, don't forget your link, it's right here 👇")}
                  rows={3}
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-zinc-500 focus:border-accent/40 focus:outline-none resize-none"
                  maxLength={1000}
                />
                <div className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                  <span className="text-xs text-muted">{t("Send it")}</span>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={clickReminderDelayMinutes}
                    onChange={(e) =>
                      setClickReminderDelayMinutes(
                        Math.max(5, Math.min(1440, Math.floor(Number(e.target.value) || 5)))
                      )
                    }
                    className="w-20 rounded-lg border border-border bg-surface px-2 py-1 text-sm text-foreground focus:border-accent/40 focus:outline-none"
                  />
                  <span className="text-xs text-muted">
                    {t("minutes after the link")}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {t("Only sent to people who haven't clicked yet, with the link button again. It needs an open conversation: follow condition, opening DM, email, or a DM keyword.")}
                  {" {username}"} {t("personalizes it. Max 24 hours, to stay inside Instagram's messaging window.")}
                </p>
              </div>
            )}
          </div>
          </>
          )}
        </div>
        </StepCard>

        {mode === "edit" && campaignId && (
          <div className="panel flex flex-wrap items-center justify-between gap-3 border border-dashed p-4 sm:p-5">
            <div className="min-w-0 flex-1 basis-60">
              <p className="text-sm font-extrabold text-foreground">{t("Need more steps, waits or choices?")}</p>
              <p className="mt-0.5 text-sm text-muted">
                {hasDraftFlow
                  ? t("Your saved steps are waiting. Save this form first: unsaved changes are lost.")
                  : t("Turn this campaign into steps. Nothing changes until you switch them on. Save this form first: unsaved changes are lost.")}
              </p>
            </div>
            <a href={`/campaigns/${campaignId}/flow`} className={buttonClass.secondary}>
              {hasDraftFlow ? t("Resume my steps") : t("Turn into steps")}
            </a>
          </div>
        )}
      </div>

      {/* Right: preview */}
      <div>
        <div className="flex min-w-0 flex-col items-center gap-3 lg:sticky lg:top-0 lg:[@media(max-height:1000px)]:[zoom:0.84]">
          <p className="self-start text-sm font-bold text-foreground">{t("Phone preview")}</p>
          <CampaignPreview
            tab={previewTab}
            onTabChange={setPreviewTab}
            username={username}
            avatarUrl={avatarUrl}
            postThumb={postThumb}
            caption={postCaption}
            sampleComment={keywords[0] ?? ""}
            dmTriggerEnabled={dmTriggerEnabled}
            publicReplyEnabled={publicReplyEnabled}
            publicReplyMessage={
              trigger.publicReplySource === "library"
                ? replyLibrary[0] ?? ""
                : publicReplyMessages.find((m) => m.trim()) ?? ""
            }
            openingDmEnabled={!asSteps && openingDmEnabled}
            openingDmMessage={openingDmMessage}
            openingDmButtonLabel={openingDmButtonLabel}
            revealMessage={dmMessage}
            hasLink={Boolean(trackedDestinationUrl.trim())}
            linkButtonLabel={linkButtonLabel || defaults.linkButton}
            linkUrl={trackedDestinationUrl.trim() || undefined}
            hasSecondLink={
              secondLinkOpen && Boolean(secondaryDestinationUrl.trim())
            }
            secondLinkButtonLabel={secondaryButtonLabel || defaults.linkButton}
            requireFollow={!asSteps && requireFollow}
            followPromptMessage={followPromptMessage}
            followPromptButtonLabel={followPromptButtonLabel || defaults.followButton}
            requireEmail={!asSteps && requireEmail}
            emailPromptMessage={emailPromptMessage}
            askFirstName={askFirstName}
            firstNamePromptMessage={firstNamePromptMessage}
            firstNameThanksMessage={firstNameThanksMessage}
            followUpEnabled={!asSteps && followUpEnabled}
            followUpMessage={followUpMessage}
            followUpDelayMinutes={followUpDelayMinutes}
          />
        </div>
      </div>
      </div>
    </div>
  );
}
