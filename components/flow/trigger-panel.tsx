"use client";

import AccountSelect, { type AccountOption } from "@/components/account-select";
import { fieldClass } from "@/components/campaign/controls";
import type { TriggerValue } from "@/components/campaign/trigger";
import { PublicReplyFields, TriggerWhenFields } from "@/components/campaign/trigger-fields";
import { useI18n } from "@/lib/i18n/provider";

/** Everything the trigger card sets, edited right beside the path. */
export default function TriggerPanel({
  name,
  onName,
  accounts,
  accountId,
  onAccount,
  value,
  onChange,
  usedPosts,
}: {
  name: string;
  onName: (name: string) => void;
  accounts: AccountOption[];
  accountId: string;
  onAccount: (id: string) => void;
  value: TriggerValue;
  onChange: (patch: Partial<TriggerValue>) => void;
  usedPosts: Record<string, string>;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-5">
      <label className="block space-y-1.5">
        <span className="text-sm font-bold text-foreground">{t("Campaign name")}</span>
        <input value={name} onChange={(e) => onName(e.target.value)} maxLength={100} className={fieldClass} />
      </label>
      {accounts.length > 1 && (
        <AccountSelect accounts={accounts} value={accountId} onChange={onAccount} includeAll={false} label={t("Instagram account")} />
      )}
      <TriggerWhenFields
        inPath
        value={value}
        onChange={onChange}
        accountId={accountId}
        usedPosts={usedPosts}
        onSelectPost={(id, url) => onChange({ postId: id, postUrl: url ?? null })}
      />
      <div className="space-y-2 border-t border-border pt-4">
        <h3 className="text-sm font-bold text-foreground">{t("Reply under the post")}</h3>
        <PublicReplyFields value={value} onChange={onChange} />
      </div>
    </div>
  );
}
