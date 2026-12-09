"use client";

import { useEffect, useState } from "react";
import { BUILT_IN_REPLY_LIBRARY } from "@/lib/reply-library";

let cached: string[] | null = null;
const listeners = new Set<(r: string[]) => void>();

/** Tell every mounted reader that the library changed (after a save). */
export function publishReplyLibrary(next: string[]) {
  cached = next;
  listeners.forEach((fn) => fn(next));
}

/** The workspace's public-reply library (Settings → Reply library). */
export function useReplyLibrary(): string[] {
  const [replies, setReplies] = useState<string[]>(cached ?? BUILT_IN_REPLY_LIBRARY);

  useEffect(() => {
    listeners.add(setReplies);
    if (!cached) {
      fetch("/api/workspace/reply-library")
        .then((r) => r.json())
        .then((d) => {
          if (d.success) publishReplyLibrary(d.data.replies);
        })
        .catch(() => {});
    }
    return () => {
      listeners.delete(setReplies);
    };
  }, []);

  return replies;
}
