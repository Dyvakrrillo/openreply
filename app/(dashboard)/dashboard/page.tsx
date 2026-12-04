"use client";

/**
 * Dashboard Home Page
 *
 * Three headline figures and a line of details, 7-day chart, keywords and
 * recent activity feed.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import Link from "next/link";
import { buttonClass } from "@/components/campaign/campaign-header";
import StatusBadge from "@/components/status-badge";

interface DashboardStats {
  userName: string | null;
  contactsCount: number;
  totalAutomations: number;
  activeAutomations: number;
  dmsSentToday: number;
  dmsSentWeek: number;
  dmsSentMonth: number;
  dmsSkippedMonth: number;
  dmsFailedMonth: number;
  totalDMs: number;
  clicksThisMonth: number;
  totalClicks: number;
  ctrThisMonth: number;
  instagramAccounts: AccountOption[];
  selectedInstagramAccountId: string | null;
  topKeywords: { keyword: string; count: number }[];
  dailyDMs: { date: string; count: number }[];
  recentLogs: Array<{
    id: string;
    commenterName: string | null;
    commentText: string;
    status: string;
    createdAt: string;
    automation: { name: string };
    instagramAccount?: { username: string };
  }>;
}

export default function DashboardPage() {
  const { t, label } = useI18n();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState("all");

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedAccountId !== "all") {
      params.set("instagramAccountId", selectedAccountId);
    }

    fetch(`/api/dashboard/stats${params.size ? `?${params}` : ""}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) setStats(data.data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedAccountId]);

  function handleAccountChange(accountId: string) {
    setLoading(true);
    setSelectedAccountId(accountId);
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="panel h-32 border p-5">
              <div className="h-4 w-24 rounded bg-surface-hover/60" />
              <div className="mt-4 h-9 w-20 rounded bg-surface-hover" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const maxDM = Math.max(...(stats?.dailyDMs.map((d) => d.count) ?? [1]), 1);

  const connectedCount = stats?.instagramAccounts.length ?? 0;

  return (
    <div className="space-y-8">
      {/* Greeting header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
            {t("Hello, {name}!", { name: stats?.userName ?? t("there") })}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t(connectedCount === 1 ? "{count} connected account" : "{count} connected accounts", { count: connectedCount })}
            {" · "}
            {t(stats?.contactsCount === 1 ? "{count} contact" : "{count} contacts", { count: stats?.contactsCount ?? 0 })}
            {" · "}
            <a href="/logs" className="text-accent hover:underline">
              {t("See activity")}
            </a>
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {stats && stats.instagramAccounts.length > 1 && (
            <AccountSelect
              accounts={stats.instagramAccounts}
              value={selectedAccountId}
              onChange={handleAccountChange}
            />
          )}
          <Link href="/campaigns" className={buttonClass.secondary}>{t("Campaigns")}</Link>
          <Link href="/campaigns/new" className={buttonClass.primary}>{t("New Campaign")}</Link>
        </div>
      </div>

      {/* The three figures that matter, then the details on one line */}
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
          {[
            { label: t("Active Campaigns"), value: stats?.activeAutomations ?? 0, note: null },
            { label: t("DMs Sent"), value: stats?.dmsSentMonth ?? 0, note: t("this month") },
            { label: t("CTR"), value: `${stats?.ctrThisMonth ?? 0}%`, note: t("this month") },
          ].map((figure) => (
            <div key={figure.label} className="panel border p-4 sm:p-5">
              <p className="text-sm font-bold text-muted">{figure.label}</p>
              <p className="mt-1 text-4xl font-extrabold text-foreground">{figure.value}</p>
              <p className="mt-0.5 min-h-4 text-xs text-muted">{figure.note}</p>
            </div>
          ))}
        </div>
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          <span className="font-bold text-foreground">{t("This month")}</span>
          <span>{t("Clicks")} : <b className="text-foreground">{stats?.clicksThisMonth ?? 0}</b></span>
          <span>{t("Skipped")} : <b className="text-foreground">{stats?.dmsSkippedMonth ?? 0}</b></span>
          <span>{t("Failed")} : <b className="text-foreground">{stats?.dmsFailedMonth ?? 0}</b></span>
        </p>
      </div>

      {/* Chart + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-6 gap-4 sm:gap-6">
        {/* 7-Day Chart */}
        <div className="lg:col-span-3 panel border p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-foreground mb-6">{t("DMs — Last 7 Days")}</h2>
          <div className="flex items-end gap-1.5 h-40 sm:gap-2">
            {stats?.dailyDMs.map((day) => (
              <div key={label(day.date)} className="min-w-0 flex-1 h-full flex flex-col items-center gap-2">
                <span className="text-xs text-muted font-medium">{day.count}</span>
                {/* A percentage height needs a parent with a definite height, so
                    the bar sits in a wrapper that fills the column's free space. */}
                <div className="w-full min-h-0 flex-1 flex items-end">
                  <div
                    className="w-full rounded-sm bg-accent min-h-[4px]"
                    style={{ height: `${Math.max((day.count / maxDM) * 100, 4)}%` }}
                  />
                </div>
                {/* Seven labels share a phone's width, so they must not wrap. */}
                <span className="w-full truncate text-center text-[10px] text-zinc-500">
                  {label(day.date)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Top Keywords */}
        <div className="lg:col-span-1 panel border p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-foreground mb-4">{t("Top Keywords")}</h2>
          <div className="space-y-3">
            {stats?.topKeywords.length === 0 && (
              <p className="text-sm text-muted py-8">{t("No keyword matches yet")}</p>
            )}
            {stats?.topKeywords.map((keyword) => (
              <div key={keyword.keyword} className="flex items-center justify-between gap-3">
                <span className="truncate text-sm font-medium text-foreground">
                  {keyword.keyword}
                </span>
                <span className="text-xs text-muted">{keyword.count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-2 panel border p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-foreground mb-4">{t("Recent Activity")}</h2>
          <div className="space-y-3 max-h-60 overflow-y-auto">
            {stats?.recentLogs.length === 0 && (
              <p className="text-sm text-muted text-center py-8">{t("No activity yet")}</p>
            )}
            {stats?.recentLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">
                    @{log.commenterName ?? "unknown"}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {log.instagramAccount
                      ? `@${log.instagramAccount.username} · `
                      : ""}
                    {log.commentText}
                  </p>
                </div>
                <StatusBadge status={log.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
