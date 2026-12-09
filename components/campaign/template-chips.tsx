"use client";

import { useI18n } from "@/lib/i18n/provider";
import type { CampaignTemplateItem } from "@/lib/campaign-templates";

/**
 * What a template contains, as small pills in the order the person receives
 * it. Shared by the picker, the save confirmation and Settings so the same
 * template always reads the same way.
 */
export default function TemplateChips({
  highlights,
  max,
}: {
  highlights: CampaignTemplateItem["highlights"];
  /** Show this many, then "+N" (the picker has little room). */
  max?: number;
}) {
  const { t } = useI18n();
  if (highlights.length === 0) {
    return <span className="text-xs text-muted">{t("Just the message with the link")}</span>;
  }
  const shown = max ? highlights.slice(0, max) : highlights;
  const hidden = highlights.length - shown.length;
  return (
    <span className="flex flex-wrap gap-1">
      {shown.map((h) => (
        <span key={h} className="rounded-full bg-zinc-500/10 px-2 py-0.5 text-[11px] font-bold text-muted">
          {t(h)}
        </span>
      ))}
      {hidden > 0 && (
        <span className="rounded-full bg-zinc-500/10 px-2 py-0.5 text-[11px] font-bold text-muted">+{hidden}</span>
      )}
    </span>
  );
}
