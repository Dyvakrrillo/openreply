"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { BUILT_IN_REPLY_LIBRARY, REPLY_LIBRARY_MAX, REPLY_MAX_LENGTH } from "@/lib/reply-library";
import { publishReplyLibrary } from "./use-reply-library";

/**
 * Settings → Reply library: the public replies campaigns draw from at random
 * when they are set to use the library.
 */
export default function ReplyLibrarySettings() {
  const { t } = useI18n();
  const [replies, setReplies] = useState<string[] | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/workspace/reply-library")
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || !d.success) return;
        setReplies(d.data.replies);
        setCanEdit(d.data.canEdit);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function save() {
    if (!replies) return;
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/workspace/reply-library", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replies }),
      });
      const body = await res.json();
      if (!body.success) throw new Error(body.error || "Error");
      setReplies(body.data.replies);
      publishReplyLibrary(body.data.replies);
      setStatus({ tone: "ok", text: t("Saved.") });
    } catch (err) {
      setStatus({ tone: "error", text: err instanceof Error ? err.message : t("Save failed") });
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-accent/40 focus:outline-none disabled:opacity-60";

  return (
    <section className="panel rounded p-4 sm:p-6 space-y-4">
      <div>
        <h2 className="text-base font-semibold">{t("Reply library")}</h2>
        <p className="mt-1 text-sm text-muted">
          {t(
            "Public replies for campaigns set to use the library. One is picked at random each time, never the same one twice in a row. {username} personalizes.",
            { username: "{username}" }
          )}
        </p>
      </div>

      {!replies ? (
        <p className="text-sm text-muted">{t("Loading…")}</p>
      ) : (
        <>
          <div className="space-y-2">
            {replies.map((reply, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={reply}
                  disabled={!canEdit}
                  onChange={(e) => setReplies(replies.map((r, idx) => (idx === i ? e.target.value : r)))}
                  placeholder={t("Sent you a DM! 📩")}
                  maxLength={REPLY_MAX_LENGTH}
                  className={fieldClass}
                />
                {canEdit && replies.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setReplies(replies.filter((_, idx) => idx !== i))}
                    className="shrink-0 px-2 text-muted hover:text-error"
                    aria-label={t("Remove reply")}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            {canEdit && replies.length < REPLY_LIBRARY_MAX && (
              <button
                type="button"
                onClick={() => setReplies([...replies, ""])}
                className="w-full rounded-lg border border-dashed border-border-hover py-2 text-sm font-bold text-accent hover:border-accent"
              >
                {t("+ Add a reply")}
              </button>
            )}
          </div>

          {canEdit ? (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setReplies([...BUILT_IN_REPLY_LIBRARY])}
                className="text-xs text-muted hover:text-foreground"
              >
                {t("Reset to suggestions")}
              </button>
              <div className="flex items-center gap-3">
                {status && (
                  <span className={`text-sm ${status.tone === "ok" ? "text-success" : "text-error"}`}>{status.text}</span>
                )}
                <button
                  onClick={save}
                  disabled={saving}
                  className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
                >
                  {saving ? t("Saving…") : t("Save")}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">{t("Only owners and admins can change the reply library")}</p>
          )}
        </>
      )}
    </section>
  );
}
