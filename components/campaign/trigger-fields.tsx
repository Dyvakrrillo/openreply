"use client";

import PostPicker from "@/components/post-picker";
import { useI18n } from "@/lib/i18n/provider";
import { Radio, ToggleRow, fieldClass } from "./controls";
import { parseKeywords, type TriggerValue } from "./trigger";
import { DEFAULT_REFUSED_DM_REPLY, renderRefusedDmReply } from "@/lib/campaigns/refused-dm-reply";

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
  const { publicReplyEnabled, publicReplyMessages, publicReplySource } = value;
  const fromLibrary = publicReplySource === "library";

  return (
    <div className="space-y-2">
      <ToggleRow on={publicReplyEnabled} onToggle={() => onChange({ publicReplyEnabled: !publicReplyEnabled })}>
        {t("reply to their comments under the post")}
      </ToggleRow>
      {publicReplyEnabled && (
        <div className="space-y-2">
          <div className="inline-flex rounded-full bg-surface p-1 text-sm">
            {(
              [
                ["library", t("From my reply library")],
                ["own", t("Written for this campaign")],
              ] as const
            ).map(([source, label]) => (
              <button
                key={source}
                type="button"
                onClick={() => onChange({ publicReplySource: source })}
                className={`rounded-full px-3 py-1 font-medium ${
                  publicReplySource === source ? "bg-accent text-white" : "text-muted hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {fromLibrary ? (
            <p className="text-xs text-muted">
              {t("Picked at random from your reply library, never the same one twice in a row.")}{" "}
              <a href="/settings" className="font-semibold text-accent hover:underline">
                {t("Edit the library")}
              </a>
            </p>
          ) : (
            <>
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
            </>
          )}
          <RefusedDmReplyFields value={value} onChange={onChange} />
        </div>
      )}
    </div>
  );
}

/** The second reply, for people Instagram does not let the account write to first. */
function RefusedDmReplyFields({ value, onChange }: { value: TriggerValue; onChange: Change }) {
  const { t } = useI18n();
  const { refusedDmReplyEnabled: enabled, refusedDmReplyMessage: message } = value;
  const keyword = value.matchMode === "specific" ? parseKeywords(value.keywordText)[0]?.toUpperCase() : undefined;
  const canSend = value.dmTriggerEnabled && Boolean(keyword);

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <ToggleRow on={enabled} onToggle={() => onChange({ refusedDmReplyEnabled: !enabled })}>
        {t("catch-up reply if Instagram blocks the DM")}
      </ToggleRow>
      {enabled && (
        <>
          <p className="text-xs text-muted">
            {t("Posted once under the comment, after your reply, to invite the person to write to you first.")}
          </p>
          <textarea
            value={message}
            onChange={(e) => onChange({ refusedDmReplyMessage: e.target.value })}
            placeholder={DEFAULT_REFUSED_DM_REPLY}
            aria-label={t("Catch-up reply message")}
            maxLength={900}
            rows={4}
            className={`${fieldClass} resize-y`}
          />
          <p className="text-xs text-muted">
            {t("Leave empty to use the text shown. {keyword} is replaced by your first keyword.", { keyword: "{keyword}" })}
          </p>
          {canSend ? (
            <p className="rounded-lg bg-surface-hover px-3 py-2 text-xs text-foreground">
              {renderRefusedDmReply(message, keyword!)}
            </p>
          ) : (
            <div className="space-y-2 rounded-lg border border-dashed border-border-hover px-3 py-2.5">
              <p className="text-xs font-semibold text-foreground">
                {keyword
                  ? t("Not active yet: the campaign must also reply when someone DMs these words.")
                  : t("Not active: it needs a specific keyword.")}
              </p>
              {keyword && (
                <button
                  type="button"
                  onClick={() => onChange({ dmTriggerEnabled: true })}
                  className="text-xs font-bold text-accent hover:underline"
                >
                  {t("Turn on replies to DMs")}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
