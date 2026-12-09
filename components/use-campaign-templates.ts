"use client";

import { useCallback, useEffect, useState } from "react";
import type { CampaignTemplateItem } from "@/lib/campaign-templates";

type State = { templates: CampaignTemplateItem[]; canEdit: boolean };

let cached: State | null = null;
const listeners = new Set<(s: State) => void>();

function publish(next: State) {
  cached = next;
  listeners.forEach((fn) => fn(next));
}

async function load() {
  const res = await fetch("/api/campaign-templates", { cache: "no-store" });
  const body = await res.json();
  if (body.success) publish({ templates: body.data.templates, canEdit: body.data.canEdit });
}

/** Tell every mounted reader that the templates changed. */
export function refreshCampaignTemplates() {
  return load().catch(() => {});
}

/** The workspace's campaign templates (Settings → Campaign templates). */
export function useCampaignTemplates(): State & { loaded: boolean; reload: () => Promise<void> } {
  const [state, setState] = useState<State>(cached ?? { templates: [], canEdit: false });
  const [loaded, setLoaded] = useState(Boolean(cached));

  useEffect(() => {
    const listener = (s: State) => {
      setState(s);
      setLoaded(true);
    };
    listeners.add(listener);
    // Always refetch: a template may have been saved on another screen.
    load()
      .catch(() => {})
      .finally(() => setLoaded(true));
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const reload = useCallback(() => load().catch(() => {}), []);
  return { ...state, loaded, reload };
}
