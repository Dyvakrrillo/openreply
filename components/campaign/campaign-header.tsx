"use client";

/**
 * The one header of a campaign: name, state, actions and the two tabs. A
 * campaign has a single editing screen (the path, or the simple form) next to
 * its results.
 */

import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";

export function StatusPill({ active }: { active: boolean }) {
  const { t } = useI18n();
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
        active ? "bg-success/10 text-success" : "bg-zinc-500/10 text-muted"
      }`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {active ? t("Live") : t("Paused")}
    </span>
  );
}

export function ModePill({ path, steps }: { path: boolean; steps?: number }) {
  const { t } = useI18n();
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
        path ? "bg-surface-hover text-accent-hover" : "bg-zinc-500/10 text-muted"
      }`}
    >
      {path ? (steps ? t("Path · {count} steps", { count: steps }) : t("Path")) : t("Simple")}
    </span>
  );
}

export default function CampaignHeader({
  campaignId,
  name,
  isActive,
  path,
  tab,
  hint,
  actions,
}: {
  campaignId: string;
  name: string;
  isActive: boolean;
  /** True when the campaign is edited as a path, false for the simple form. */
  path: boolean;
  /** null on a draft path, which is neither of the two tabs. */
  tab: "edit" | "results" | null;
  hint?: string;
  actions?: React.ReactNode;
}) {
  const { t } = useI18n();
  const base = `/campaigns/${campaignId}`;
  const tabs = [
    { key: "edit", href: `${base}/${path ? "flow" : "edit"}`, label: path ? t("Path") : t("Settings") },
    { key: "results", href: base, label: t("Results") },
  ] as const;

  return (
    <div className="border-b border-border">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <Link href="/campaigns" className="text-xs font-semibold text-muted hover:text-foreground">
            {t("← Campaigns")}
          </Link>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="min-w-0 truncate text-xl font-extrabold text-foreground">{name}</h2>
            <StatusPill active={isActive} />
            <ModePill path={path} />
          </div>
          {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
        </div>
        {actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{actions}</div>}
      </div>
      {/* Plain links: a full page load lets the browser warn about unsaved changes. */}
      <nav className="mt-2 flex gap-5">
        {tabs.map((item) => (
          <a
            key={item.key}
            href={item.href}
            aria-current={tab === item.key ? "page" : undefined}
            className={`-mb-px border-b-[3px] pb-2 pt-1 text-sm font-bold ${
              tab === item.key ? "border-accent text-foreground" : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}

export const buttonClass = {
  primary:
    "whitespace-nowrap rounded-lg bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-50",
  secondary:
    "whitespace-nowrap rounded-lg border border-border bg-background px-4 py-2 text-sm font-bold text-foreground hover:border-border-hover disabled:opacity-50",
};
