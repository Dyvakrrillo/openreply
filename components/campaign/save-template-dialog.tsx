"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/provider";
import { TEMPLATE_NAME_MAX, type CampaignTemplateItem } from "@/lib/campaign-templates";
import { Toggle } from "./controls";
import { buttonClass } from "./campaign-header";
import TemplateChips from "./template-chips";
import { refreshCampaignTemplates } from "@/components/use-campaign-templates";

/**
 * "Save as template": name it, see what is kept and what is not, save. The
 * dialog then becomes its own confirmation and offers the obvious next step,
 * so nobody wonders where the template went.
 */
export default function SaveTemplateDialog({
  campaign,
  onClose,
}: {
  campaign: { id: string; name: string; hasLinks: boolean };
  onClose: () => void;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(campaign.name.slice(0, TEMPLATE_NAME_MAX));
  const [keepLinks, setKeepLinks] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<CampaignTemplateItem | null>(null);

  useEffect(() => {
    nameRef.current?.select();
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError(t("Give the template a name"));
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/campaign-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ automationId: campaign.id, name, keepLinks }),
      });
      const body = await res.json();
      if (!body.success) throw new Error(body.error || "Error");
      setSaved(body.data);
      void refreshCampaignTemplates();
    } catch (err) {
      setError(err instanceof Error && err.message !== "Error" ? err.message : t("Could not save the template."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-xl sm:p-6"
      >
        {saved ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-success/10 text-success">
                <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 10.5l4 4 8-9" />
                </svg>
              </span>
              <div className="min-w-0">
                <h2 id={titleId} className="text-lg font-extrabold text-foreground">
                  {t("Template saved")}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {t("“{name}” now appears when you create a new campaign, and in Settings.", { name: saved.name })}
                </p>
              </div>
            </div>
            <TemplateChips highlights={saved.highlights} />
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className={buttonClass.secondary}>
                {t("Done")}
              </button>
              <Link href={`/campaigns/new?template=${saved.id}`} className={buttonClass.primary}>
                {t("Create a campaign from it")}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={save} className="space-y-4">
            <div>
              <h2 id={titleId} className="text-lg font-extrabold text-foreground">
                {t("Save as template")}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {t("Reuse this campaign's messages and options in new campaigns, so you only pick the post and the keywords.")}
              </p>
            </div>

            <label className="block text-sm font-bold text-foreground">
              {t("Template name")}
              <input
                ref={nameRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={TEMPLATE_NAME_MAX}
                autoComplete="off"
                className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-normal text-foreground focus:border-accent focus:outline-none"
              />
            </label>

            <dl className="space-y-3 rounded-xl bg-surface px-3.5 py-3 text-sm">
              <div>
                <dt className="text-xs font-extrabold uppercase tracking-wide text-success">{t("Kept")}</dt>
                <dd className="mt-0.5 text-muted">
                  {t("The messages, the email, follow and first-name steps, the delays and the public reply.")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("Not kept")}</dt>
                <dd className="mt-0.5 text-muted">{t("The post, the keywords, the Instagram account and the results.")}</dd>
              </div>
            </dl>

            {campaign.hasLinks && (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-border px-3.5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">{t("Keep the link too")}</p>
                  <p className="text-xs text-muted">{t("Handy when every campaign sends people to the same link.")}</p>
                </div>
                <Toggle on={keepLinks} onToggle={() => setKeepLinks((v) => !v)} label={t("Keep the link too")} />
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm font-semibold text-error">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} disabled={saving} className={buttonClass.secondary}>
                {t("Cancel")}
              </button>
              <button type="submit" disabled={saving || !name.trim()} className={buttonClass.primary}>
                {saving ? t("Saving…") : t("Save template")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
