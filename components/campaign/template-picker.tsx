"use client";

import { useI18n } from "@/lib/i18n/provider";
import type { CampaignTemplateItem } from "@/lib/campaign-templates";
import TemplateChips from "./template-chips";

function CheckBadge() {
  return (
    <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-white">
      <svg viewBox="0 0 20 20" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 10.5l4 4 8-9" />
      </svg>
    </span>
  );
}

function Choice({
  selected,
  onSelect,
  title,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex min-h-[5.25rem] w-full flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
        selected ? "border-accent bg-accent/5" : "border-border bg-background hover:border-border-hover"
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-extrabold text-foreground">{title}</span>
        {selected && <CheckBadge />}
      </span>
      {children}
    </button>
  );
}

/**
 * "Start from": a blank campaign or one of the saved templates. With no
 * template yet it explains how to make one instead of showing an empty grid.
 */
export default function TemplatePicker({
  templates,
  loaded,
  selectedId,
  onSelect,
}: {
  templates: CampaignTemplateItem[];
  loaded: boolean;
  selectedId: string | null;
  onSelect: (template: CampaignTemplateItem | null) => void;
}) {
  const { t } = useI18n();

  if (!loaded) {
    return (
      <div className="space-y-2" aria-hidden>
        <div className="h-4 w-24 rounded bg-surface" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div className="panel h-[5.25rem] rounded-xl" />
          <div className="panel h-[5.25rem] rounded-xl" />
        </div>
      </div>
    );
  }

  if (templates.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted">
        {t("Tired of retyping? Save a campaign you like as a template from its ⋯ menu in the Campaigns list, then start from it here.")}
      </p>
    );
  }

  return (
    <section className="space-y-2" aria-labelledby="template-picker-title">
      <h3 id="template-picker-title" className="text-sm font-bold text-foreground">
        {t("Start from")}
      </h3>
      <div
        role="radiogroup"
        aria-labelledby="template-picker-title"
        className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-3 ${
          templates.length > 5 ? "max-h-[23rem] overflow-y-auto pr-1" : ""
        }`}
      >
        <Choice selected={selectedId === null} onSelect={() => onSelect(null)} title={t("Blank campaign")}>
          <span className="text-xs text-muted">{t("Fill everything in yourself.")}</span>
        </Choice>
        {templates.map((template) => (
          <Choice
            key={template.id}
            selected={selectedId === template.id}
            onSelect={() => onSelect(template)}
            title={template.name}
          >
            <TemplateChips highlights={template.highlights} max={4} />
          </Choice>
        ))}
      </div>
    </section>
  );
}
