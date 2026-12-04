"use client";

/**
 * Sidebar Navigation
 *
 * Grouped nav with icons, active state and workspace section. `compact`
 * keeps only the icons on mid-size screens, to leave room for the canvas.
 */

import LanguageSwitcher from "@/components/language-switcher";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navGroups = [
  {
    label: "Everyday",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: "M3 11l9-8 9 8M5 10v10h14V10" },
      { label: "Campaigns", href: "/campaigns", icon: "M22 2L11 13M22 2l-7 20-4-9-9-4z" },
      { label: "Inbox", href: "/inbox", icon: "M4 5h16v11H9l-5 4z" },
      { label: "Contacts", href: "/contacts", icon: "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 010 7M18 15c3 .5 4 2.5 4 6" },
    ],
  },
  {
    label: "Analytics",
    items: [
      { label: "Overview", href: "/overview", icon: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z" },
      { label: "Performance", href: "/performance", icon: "M4 20V10M12 20V4M20 20v-7" },
      { label: "Audience", href: "/audience", icon: "M12 3a9 9 0 109 9h-9z" },
      { label: "Advice", href: "/advice", icon: "M9 18h6M10 22h4M12 2a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z" },
      { label: "DM Logs", href: "/logs", icon: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" },
    ],
  },
  {
    label: "Setup",
    items: [
      { label: "Settings", href: "/settings", icon: "M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" },
      { label: "API & MCP", href: "/integrations", icon: "M8 6l-6 6 6 6M16 6l6 6-6 6" },
      { label: "Diagnostics", href: "/diagnostics", icon: "M2 12h4l3-8 6 16 3-8h4" },
    ],
  },
] as const;

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceName: string;
  compact?: boolean;
}

export default function Sidebar({
  isOpen,
  onClose,
  workspaceName,
  compact = false,
}: SidebarProps) {
  const { t } = useI18n();
  const pathname = usePathname();
  // Literal class names, so Tailwind sees them.
  const hiddenWhenCompact = compact ? "lg:hidden 2xl:block" : "";

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`
          fixed top-0 left-0 z-50 h-dvh w-64 max-w-[85vw] shrink-0 bg-background border-r border-border flex flex-col
          transition-transform duration-200 ease-out
          lg:h-full lg:translate-x-0 lg:static lg:z-auto
          ${compact ? "lg:w-16 2xl:w-60" : "lg:w-60"}
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        {/* Same reason as the top bar: the drawer is full height, so the
            wordmark would otherwise land under the status bar. */}
        <div
          className={`py-5 border-b border-border px-5 ${compact ? "lg:px-4 2xl:px-5" : ""}`}
          style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}
        >
          <Link href="/dashboard" className="flex items-center gap-2 text-base font-extrabold">
            <span aria-hidden className="h-6 w-6 shrink-0 rounded-lg bg-accent" />
            <span className={hiddenWhenCompact}>OpenReply</span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 pb-4">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className={`px-3 pb-1 pt-4 text-[11px] font-extrabold uppercase tracking-wider text-muted ${hiddenWhenCompact}`}>
                {t(group.label)}
              </p>
              {compact && <hr className="mx-2 my-2 hidden border-border lg:block 2xl:hidden" />}
              {group.items.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    title={t(item.label)}
                    aria-label={t(item.label)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                      isActive
                        ? "bg-surface-hover font-extrabold text-accent-hover"
                        : "font-semibold text-muted hover:bg-surface-hover hover:text-foreground"
                    }`}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                      <path d={item.icon} />
                    </svg>
                    <span className={`truncate ${hiddenWhenCompact}`}>{t(item.label)}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={`px-5 py-4 border-t border-border ${hiddenWhenCompact}`}>
          <div className="mb-4"><LanguageSwitcher /></div>
          <p className="text-sm text-foreground truncate">{workspaceName}</p>
          <p className="text-xs text-muted">{t("Self-hosted")}</p>
        </div>
      </aside>
    </>
  );
}
