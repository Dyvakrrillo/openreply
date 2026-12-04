"use client";

import PostPicker from "@/components/post-picker";
import { useI18n } from "@/lib/i18n/provider";
import { Radio, ToggleRow, fieldClass } from "./controls";
import type { TriggerValue } from "./trigger";

type Change = (patch: Partial<TriggerValue>) => void;

/** Which posts and which words start the campaign. */
export function TriggerWhenFields({
  value,
  onChange,
  accountId,
  usedPosts,
  onSelectPost,
  inPath = false,
}: {
  value: TriggerValue;
  onChange: Change;
  accountId: string;
  usedPosts: Record<string, string>;
  onSelectPost: (id: string, url?: string, thumb?: string, caption?: string) => void;
  /** Shown beside the path, where "the reply below" would point at nothing. */
  inPath?: boolean;
}) {
  const { t } = useI18n();
  const { triggerScope, matchMode, wholeWordMatch, dmTriggerEnabled } = value;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {/* The form's numbered block already says it. */}
        {inPath && <h3 className="text-sm font-bold text-foreground">{t("When someone comments on")}</h3>}
        <Radio checked={triggerScope === "specific"} onSelect={() => onChange({ triggerScope: "specific" })}>
          {t("a specific post or reel")}
        </Radio>
        {triggerScope === "specific" && (
          <div className="rounded-lg border border-border bg-background p-2">
            <PostPicker
              selectedPostId={value.postId}
              instagramAccountId={accountId}
              usedPostIds={usedPosts}
              onSelect={onSelectPost}
            />
          </div>
        )}
        <Radio checked={triggerScope === "any"} onSelect={() => onChange({ triggerScope: "any" })}>
          {t("any post or reel")}
        </Radio>
        <Radio checked={triggerScope === "next"} onSelect={() => onChange({ triggerScope: "next" })}>
          {t("next post or reel")}
        </Radio>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-bold text-foreground">{t("And this comment has")}</h3>
        <Radio checked={matchMode === "specific"} onSelect={() => onChange({ matchMode: "specific" })}>
          {t("a specific word or words")}
        </Radio>
        {matchMode === "specific" && (
          <div className="space-y-1.5">
            <textarea
              value={value.keywordText}
              onChange={(e) => onChange({ keywordText: e.target.value.replace(/\n/g, " ") })}
              placeholder={t("Enter a word or multiple")}
              aria-label={t("a specific word or words")}
              rows={2}
              className={`${fieldClass} resize-y`}
            />
            <p className="text-xs text-muted">{t("Use commas to separate words")}</p>
            <ToggleRow on={!wholeWordMatch} onToggle={() => onChange({ wholeWordMatch: !wholeWordMatch })}>
              {t("Match part of a word")}
            </ToggleRow>
            {!wholeWordMatch && (
              <p className="text-xs text-muted">
                {t("Also fires when a keyword is part of a longer word, e.g. “link” in “links”.")}
              </p>
            )}
          </div>
        )}
        <Radio checked={matchMode === "any"} onSelect={() => onChange({ matchMode: "any" })}>
          {t("any word")}
        </Radio>
        <ToggleRow on={dmTriggerEnabled} onToggle={() => onChange({ dmTriggerEnabled: !dmTriggerEnabled })}>
          {t("also reply when someone DMs")} {matchMode === "any" ? t("anything") : t("these words")}
        </ToggleRow>
        {dmTriggerEnabled && (
          <p className="text-xs text-muted">
            {matchMode === "any"
              ? inPath
                ? t("Every DM to this account starts this path. Use with care.")
                : t("Every DM to this account gets the reply below — use with care.")
              : inPath
                ? t("A DM containing any of these words starts this path, no comment needed.")
                : t("A DM containing any of these words gets the same reply, no comment needed.")}
          </p>
        )}
      </div>
    </div>
  );
}

/** The reply posted under the comment. */
export function PublicReplyFields({ value, onChange }: { value: TriggerValue; onChange: Change }) {
  const { t } = useI18n();
  const { publicReplyEnabled, publicReplyMessages } = value;

  return (
    <div className="space-y-2">
      <ToggleRow on={publicReplyEnabled} onToggle={() => onChange({ publicReplyEnabled: !publicReplyEnabled })}>
        {t("reply to their comments under the post")}
      </ToggleRow>
      {publicReplyEnabled && (
        <div className="space-y-2">
          {publicReplyMessages.map((msg, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                value={msg}
                onChange={(e) =>
                  onChange({ publicReplyMessages: publicReplyMessages.map((m, idx) => (idx === i ? e.target.value : m)) })
                }
                placeholder={t("Sent you a DM! 📩")}
                maxLength={1000}
                className={fieldClass}
              />
              {publicReplyMessages.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChange({ publicReplyMessages: publicReplyMessages.filter((_, idx) => idx !== i) })}
                  className="shrink-0 px-2 text-muted hover:text-error"
                  aria-label={t("Remove reply")}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          {publicReplyMessages.length < 10 && (
            <button
              type="button"
              onClick={() => onChange({ publicReplyMessages: [...publicReplyMessages, ""] })}
              className="w-full rounded-lg border border-dashed border-border-hover py-2 text-sm font-bold text-accent hover:border-accent"
            >
              {t("+ Add another reply")}
            </button>
          )}
          <p className="text-xs text-muted">
            {t("One is picked at random each time, so replies don't look identical.")}
          </p>
        </div>
      )}
    </div>
  );
}
