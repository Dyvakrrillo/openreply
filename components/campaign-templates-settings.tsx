"use client";

import Link from "next/link";
import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { TEMPLATE_NAME_MAX, type CampaignTemplateItem } from "@/lib/campaign-templates";
import TemplateChips from "@/components/campaign/template-chips";
import { useCampaignTemplates } from "./use-campaign-templates";

function TemplateRow({
  template,
  canEdit,
  onChanged,
}: {
  template: CampaignTemplateItem;
  canEdit: boolean;
  onChanged: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
  const [name, setName] = useState(template.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/campaign-templates/${template.id}`, init);
      const body = await res.json();
      if (!body.success) throw new Error(body.error || "Error");
      await onChanged();
      setMode("view");
    } catch (err) {
      setError(err instanceof Error && err.message !== "Error" ? err.message : t("Save failed"));
    } finally {
      setBusy(false);
    }
  }

  const rename = () => {
    if (!name.trim() || name.trim() === template.name) return setMode("view");
    return call({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
  };

  const linkClass = "rounded px-1.5 py-1 text-sm font-semibold text-muted hover:text-foreground disabled:opacity-50";

  return (
    <li className="rounded-xl border border-border px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          {mode === "rename" ? (
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void rename();
                if (e.key === "Escape") {
                  setName(template.name);
                  setMode("view");
                }
              }}
              maxLength={TEMPLATE_NAME_MAX}
              aria-label={t("Template name")}
              className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-bold text-foreground focus:border-accent focus:outline-none"
            />
          ) : (
            <p className="truncate text-sm font-extrabold text-foreground">{template.name}</p>
          )}
          <TemplateChips highlights={template.highlights} />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {mode === "rename" ? (
            <>
              <button type="button" onClick={rename} disabled={busy} className="rounded px-1.5 py-1 text-sm font-bold text-accent hover:underline disabled:opacity-50">
                {t("Save")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setName(template.name);
                  setMode("view");
                }}
                disabled={busy}
                className={linkClass}
              >
                {t("Cancel")}
              </button>
            </>
          ) : mode === "delete" ? null : (
            <>
              <Link href={`/campaigns/new?template=${template.id}`} className="rounded px-1.5 py-1 text-sm font-bold text-accent hover:underline">
                {t("Use")}
              </Link>
              {canEdit && (
                <>
                  <button type="button" onClick={() => setMode("rename")} className={linkClass}>
                    {t("Rename")}
                  </button>
                  <button type="button" onClick={() => setMode("delete")} className="rounded px-1.5 py-1 text-sm font-semibold text-muted hover:text-error">
                    {t("Delete")}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {mode === "delete" && (
        <div role="alertdialog" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-error/5 px-3 py-2.5">
          <p className="text-sm text-foreground">{t("Delete this template? Campaigns already made from it are not affected.")}</p>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => setMode("view")} disabled={busy} className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-bold text-foreground hover:border-border-hover disabled:opacity-50">
              {t("Cancel")}
            </button>
            <button type="button" onClick={() => call({ method: "DELETE" })} disabled={busy} className="rounded-lg bg-error px-3 py-1.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50">
              {t("Delete")}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-error">
          {error}
        </p>
      )}
    </li>
  );
}

/**
 * Settings → Campaign templates: see, use, rename and delete the saved
 * starting points. Templates are made from the Campaigns list.
 */
export default function CampaignTemplatesSettings() {
  const { t } = useI18n();
  const { templates, canEdit, loaded, reload } = useCampaignTemplates();

  return (
    <section className="panel rounded p-4 sm:p-6 space-y-4">
      <div>
        <h2 className="text-base font-semibold">{t("Campaign templates")}</h2>
        <p className="mt-1 text-sm text-muted">
          {t("Starting points for new campaigns: pick one when you create a campaign instead of retyping the messages.")}
        </p>
      </div>

      {!loaded ? (
        <p className="text-sm text-muted">{t("Loading…")}</p>
      ) : templates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-5 text-center">
          <p className="text-sm text-muted">
            {t("No templates yet. Open a campaign's ⋯ menu in the list and choose “Save as template”.")}
          </p>
          <Link href="/campaigns" className="mt-3 inline-block text-sm font-bold text-accent hover:underline">
            {t("Go to campaigns")}
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {templates.map((template) => (
            <TemplateRow key={template.id} template={template} canEdit={canEdit} onChanged={reload} />
          ))}
        </ul>
      )}
    </section>
  );
}
