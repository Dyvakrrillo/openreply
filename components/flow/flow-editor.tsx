"use client";

import "@xyflow/react/dist/style.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeChange,
  type OnConnectEnd,
} from "@xyflow/react";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import {
  connectStep,
  disconnectTarget,
  stepOutputs,
  validateFlow,
  type Flow,
  type FlowStep,
  type FlowStepType,
} from "@/lib/flows/types";
import { ADDABLE_STEPS, STEP_TITLES, createStep } from "./flow-meta";
import { FlowStatsContext, nodeTypes, stepLabel, TriggerSummaryContext, type StepNode, type TriggerSummary } from "./flow-nodes";
import type { FlowStepStats } from "@/lib/flows/stats";
import type { MessageDefaults } from "@/lib/message-defaults";
import FlowInspector from "./flow-inspector";
import FlowPreview, { StepPreview } from "./flow-preview";
import TriggerPanel from "./trigger-panel";
import type { AccountOption } from "@/components/account-select";
import CampaignHeader, { buttonClass } from "@/components/campaign/campaign-header";
import { useReplyLibrary } from "@/components/use-reply-library";
import {
  parseKeywords,
  triggerFromCampaign,
  triggerPayload,
  triggerProblem,
  type TriggerSource,
  type TriggerValue,
} from "@/components/campaign/trigger";

type CampaignInfo = {
  id: string;
  name: string;
  isActive: boolean;
  instagramAccountId: string;
  username: string | null;
  keywords: string[];
  matchAnyWord: boolean;
  matchAnyPost: boolean;
  pendingNextReel: boolean;
  dmTriggerEnabled: boolean;
  publicReplyEnabled: boolean;
};

type Loaded = {
  messageDefaults?: MessageDefaults;
  otherCampaigns?: { id: string; name: string; isActive: boolean }[];
  flow: Flow;
  formFlow: Flow;
  derived: boolean;
  flowEnabled: boolean;
  flowSavedAt: string | null;
  campaign: CampaignInfo;
};

/** The stored campaign, as the campaigns API returns it. */
type CampaignRecord = TriggerSource & {
  id: string;
  name: string;
  isActive: boolean;
  instagramAccountId: string;
};

type Settings = { record: CampaignRecord; others: CampaignRecord[]; accounts: AccountOption[] };

type Dims = Record<string, { width: number; height: number }>;
type AddMenu = { x: number; y: number; flowPos: { x: number; y: number }; from?: { source: string; handle: string } };

const EDGE_STYLE = { stroke: "#9b94b4", strokeWidth: 2 };
const ACCENT = "#5b3fa8";

function Editor({ data, settings, onSaved }: { data: Loaded; settings: Settings; onSaved: (savedAt: string) => void }) {
  const { t } = useI18n();
  const replyLibrary = useReplyLibrary();
  const { screenToFlowPosition, fitView } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const fitted = useRef(false);
  const [flow, setFlow] = useState<Flow>(data.flow);

  // Frame the whole flow once every card has been measured.
  useEffect(() => {
    if (!nodesInitialized || fitted.current) return;
    fitted.current = true;
    // Long flows open on their beginning at a readable size, like reading
    // left to right; the rest is a scroll or a zoom-out away.
    const firstSteps = [...flow.steps]
      .sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y)
      // Fewer cards on a phone, so the first ones stay readable.
      .slice(0, (document.querySelector(".react-flow")?.clientWidth ?? 1000) < 640 ? 2 : 4)
      .map((s) => ({ id: s.id }));
    requestAnimationFrame(() => fitView({ nodes: firstSteps, padding: 0.12, maxZoom: 1 }));
    // Runs once, on the steps as first loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodesInitialized, fitView]);
  const [derived, setDerived] = useState(data.derived);
  const [enabled, setEnabled] = useState(data.flowEnabled);
  const [switching, setSwitching] = useState(false);
  const [dims, setDims] = useState<Dims>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const [menu, setMenu] = useState<AddMenu | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [stats, setStats] = useState<Record<string, FlowStepStats> | null>(null);

  const { campaign } = data;
  const { record, others, accounts } = settings;
  const [name, setName] = useState(record.name);
  const [accountId, setAccountId] = useState(record.instagramAccountId);
  const [isActive, setIsActive] = useState(record.isActive);
  const [triggerValue, setTriggerValue] = useState<TriggerValue>(() => triggerFromCampaign(record));
  const [triggerDirty, setTriggerDirty] = useState(false);
  const [wide, setWide] = useState(false);
  // Set by the new-campaign page when the steps were chosen there.
  const [justCreated] = useState(() => new URLSearchParams(window.location.search).has("created"));
  const [previewMode, setPreviewMode] = useState<"step" | "sim">("step");
  const [menuOpen, setMenuOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
  const username = accounts.find((a) => a.id === accountId)?.username ?? campaign.username ?? "yourbrand";

  const usedPosts = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of others) {
      if (a.postId && a.instagramAccountId === accountId && a.id !== record.id) map[a.postId] = a.name;
    }
    return map;
  }, [others, accountId, record.id]);

  function changeTrigger(patch: Partial<TriggerValue>) {
    setTriggerValue((v) => ({ ...v, ...patch }));
    setTriggerDirty(true);
    setMessage(null);
  }

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/instagram/profile?${new URLSearchParams({ instagramAccountId: accountId })}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setAvatarUrl(d.success ? d.data.profilePictureUrl ?? null : null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  // Per-card numbers. Shown once the campaign has run on its steps (or ever
  // did); a canvas that never ran would only show zeros.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/automations/flow/stats?id=${campaign.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || !d.success) return;
        const steps = d.data.steps as Record<string, FlowStepStats>;
        setStats(Object.keys(steps).length > 0 || data.flowEnabled ? steps : null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [campaign.id, data.flowEnabled]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty && !triggerDirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, triggerDirty]);

  const update = useCallback((fn: (f: Flow) => Flow) => {
    setFlow((f) => fn(f));
    setDirty(true);
    setMessage(null);
  }, []);

  const replaceStep = useCallback(
    (step: FlowStep) => update((f) => ({ ...f, steps: f.steps.map((s) => (s.id === step.id ? step : s)) })),
    [update]
  );

  const deleteSteps = useCallback(
    (ids: string[]) => {
      const removable = ids.filter((id) => flow.steps.find((s) => s.id === id)?.type !== "trigger");
      if (removable.length === 0) return;
      update((f) => ({
        ...f,
        steps: f.steps
          .filter((s) => !removable.includes(s.id))
          .map((s) => removable.reduce((acc, id) => disconnectTarget(acc, id), s)),
      }));
      if (selectedId && removable.includes(selectedId)) setSelectedId(null);
    },
    [flow.steps, selectedId, update]
  );

  // Card titles: messages are numbered in canvas order (left to right).
  const labels = useMemo(() => {
    const map = new Map<string, string>();
    let n = 0;
    [...flow.steps]
      .sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y)
      .forEach((s) => {
        if (s.type === "message") n += 1;
        map.set(s.id, stepLabel(s, n, t));
      });
    return map;
  }, [flow.steps, t]);

  const nodes: StepNode[] = useMemo(
    () =>
      flow.steps.map((s) => ({
        id: s.id,
        type: "step" as const,
        position: s.position,
        data: { step: s, label: labels.get(s.id) ?? "" },
        selected: s.id === selectedId,
        deletable: s.type !== "trigger",
        ...(dims[s.id] ? { measured: dims[s.id] } : {}),
      })),
    [flow.steps, labels, selectedId, dims]
  );

  const edges: Edge[] = useMemo(
    () =>
      flow.steps.flatMap((s) =>
        stepOutputs(s)
          .filter((o) => o.target)
          .map((o) => {
            const id = `${s.id}::${o.handle}`;
            return {
              id,
              source: s.id,
              sourceHandle: o.handle,
              target: o.target as string,
              targetHandle: "in",
              selected: id === selectedEdge,
              style: id === selectedEdge ? { ...EDGE_STYLE, stroke: ACCENT } : EDGE_STYLE,
              markerEnd: { type: MarkerType.ArrowClosed, color: id === selectedEdge ? ACCENT : "#9b94b4" },
            };
          })
      ),
    [flow.steps, selectedEdge]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<StepNode>[]) => {
      const moved = new Map<string, { x: number; y: number }>();
      const removed: string[] = [];
      const newDims: Dims = {};
      for (const c of changes) {
        if (c.type === "position" && c.position) moved.set(c.id, c.position);
        if (c.type === "remove") removed.push(c.id);
        if (c.type === "dimensions" && c.dimensions) newDims[c.id] = c.dimensions;
        if (c.type === "select") {
          if (c.selected) {
            setSelectedId(c.id);
            setSelectedEdge(null);
          } else setSelectedId((cur) => (cur === c.id ? null : cur));
        }
      }
      if (Object.keys(newDims).length) setDims((d) => ({ ...d, ...newDims }));
      if (moved.size) {
        update((f) => ({
          ...f,
          steps: f.steps.map((s) => (moved.has(s.id) ? { ...s, position: moved.get(s.id) as { x: number; y: number } } : s)),
        }));
      }
      if (removed.length) deleteSteps(removed);
    },
    [deleteSteps, update]
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      for (const c of changes) {
        if (c.type === "select") setSelectedEdge(c.selected ? c.id : null);
        if (c.type === "remove") {
          const [source, handle] = c.id.split("::");
          update((f) => ({
            ...f,
            steps: f.steps.map((s) => (s.id === source ? connectStep(s, handle, undefined) : s)),
          }));
          setSelectedEdge(null);
        }
      }
    },
    [update]
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || !c.sourceHandle || c.source === c.target) return;
      update((f) => ({
        ...f,
        steps: f.steps.map((s) => (s.id === c.source ? connectStep(s, c.sourceHandle as string, c.target) : s)),
      }));
    },
    [update]
  );

  // Dropping an arrow on empty canvas offers to create the next step there.
  const onConnectEnd: OnConnectEnd = useCallback(
    (event, state) => {
      if (state.isValid || !state.fromNode || !state.fromHandle?.id || state.fromHandle.type !== "source") return;
      const point = "changedTouches" in event ? event.changedTouches[0] : event;
      setMenu({
        x: point.clientX,
        y: point.clientY,
        flowPos: screenToFlowPosition({ x: point.clientX, y: point.clientY }),
        from: { source: state.fromNode.id, handle: state.fromHandle.id },
      });
    },
    [screenToFlowPosition]
  );

  function addStep(type: FlowStepType, at: AddMenu) {
    const step = createStep(type, { x: at.flowPos.x, y: at.flowPos.y - 30 }, data.messageDefaults);
    update((f) => ({
      ...f,
      steps: [
        ...f.steps.map((s) => (at.from && s.id === at.from.source ? connectStep(s, at.from.handle, step.id) : s)),
        step,
      ],
    }));
    setSelectedId(step.id);
    setMenu(null);
  }

  function openAddMenuFromToolbar(e: React.MouseEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const canvas = document.querySelector(".react-flow")?.getBoundingClientRect();
    const center = canvas
      ? screenToFlowPosition({ x: canvas.left + canvas.width / 2, y: canvas.top + canvas.height / 2 })
      : { x: 0, y: 0 };
    setMenu({ x: rect.left, y: rect.bottom + 6, flowPos: center });
  }

  /** One button for the whole screen: the trigger settings, then the path. */
  async function save() {
    const pathNeedsSave = dirty || derived;
    if (triggerDirty) {
      const problem = triggerProblem(triggerValue);
      if (problem) {
        setMessage({ tone: "error", text: t(problem) });
        return;
      }
    }
    if (pathNeedsSave) {
      const problems = validateFlow(flow);
      if (problems.length) {
        setMessage({ tone: "error", text: t(problems[0] as StaticMessageKey) });
        return;
      }
    }
    setSaving(true);
    setMessage(null);
    let triggerSaved = false;
    try {
      if (triggerDirty) {
        const res = await fetch(`/api/automations?id=${campaign.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim() || `Campaign for @${username}`,
            instagramAccountId: accountId,
            ...triggerPayload(triggerValue),
          }),
        });
        const body = await res.json();
        if (!body.success) {
          const fields = body.details?.fieldErrors as Record<string, string[]> | undefined;
          const first = fields && Object.keys(fields)[0];
          throw new Error(first ? `${first}: ${fields[first][0]}` : body.error || t("Failed to save campaign"));
        }
        setTriggerDirty(false);
        triggerSaved = true;
      }
      if (pathNeedsSave) {
        const res = await fetch(`/api/automations/flow?id=${campaign.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ flow }),
        });
        const body = await res.json();
        if (!body.success) throw new Error(body.error || t("Save failed"));
        setDirty(false);
        setDerived(false);
        onSaved(new Date().toISOString());
      }
      setMessage({ tone: "ok", text: t("Saved.") });
    } catch (err) {
      const text = err instanceof Error ? err.message : t("Save failed");
      setMessage({ tone: "error", text: triggerSaved ? t("The trigger is saved, but the steps are not: {error}", { error: text }) : text });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive() {
    setToggling(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/automations?id=${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });
      const body = await res.json();
      if (!body.success) throw new Error(body.error || t("Save failed"));
      setIsActive(!isActive);
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : t("Save failed") });
    } finally {
      setToggling(false);
    }
  }

  async function toggleEngine() {
    const next = !enabled;
    if (!next && triggerDirty) {
      setMessage({ tone: "error", text: t("Save your changes before switching.") });
      return;
    }
    if (next && (dirty || derived)) {
      setMessage({ tone: "error", text: t("Save the canvas before switching it on.") });
      return;
    }
    const question = next
      ? t("Switch this campaign to its steps? From now on it sends what the canvas shows.")
      : t("Switch back to the form settings? The campaign sends what it did before the canvas.");
    if (!window.confirm(question)) return;
    setSwitching(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/automations/flow?id=${campaign.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flowEnabled: next }),
      });
      const body = await res.json();
      if (!body.success) throw new Error(body.error || "Error");
      setEnabled(next);
    } catch (err) {
      const text = err instanceof Error ? err.message : "Error";
      setMessage({ tone: "error", text: t(text as StaticMessageKey) || text });
    } finally {
      setSwitching(false);
    }
  }

  function resetFromForm() {
    if (!window.confirm(t("Redraw the canvas from the campaign settings? Unsaved canvas changes are lost."))) return;
    setFlow(data.formFlow);
    setSelectedId(null);
    setDirty(true);
  }

  const selected = flow.steps.find((s) => s.id === selectedId) ?? null;
  // After a comment Instagram allows one private reply until the person taps
  // or writes back: a first message without a button stalls what follows.
  const firstStep = flow.steps.find((s) => s.id === flow.steps.find((x) => x.type === "trigger")?.next);
  const stallsAfterComment =
    firstStep?.type === "message" && !firstStep.buttons.some((b) => b.kind === "step") && Boolean(firstStep.next);
  const keywords = triggerValue.matchMode === "any" ? [] : parseKeywords(triggerValue.keywordText);
  const trigger: TriggerSummary = {
    keywords,
    matchAnyWord: triggerValue.matchMode === "any",
    scope: triggerValue.triggerScope,
    dmTriggerEnabled: triggerValue.dmTriggerEnabled,
    publicReplyEnabled: triggerValue.publicReplyEnabled,
    catchUpReply:
      triggerValue.publicReplyEnabled && triggerValue.refusedDmReplyEnabled &&
      triggerValue.dmTriggerEnabled && keywords.length > 0,
  };
  // Restart the simulation whenever what it plays changes (not on drag).
  const previewKey = JSON.stringify(flow.steps.map((s) => ({ ...s, position: null })));
  const shownPreview = selected ? previewMode : "sim";
  const keywordSample = triggerValue.matchMode === "any" ? t("any word") : keywords[0] ?? "…";
  const nothingToSave = !dirty && !derived && !triggerDirty;

  function toggleWide() {
    const next = !wide;
    setWide(next);
    // Wait for the canvas to take its new width before framing it.
    if (next) window.setTimeout(() => fitView({ padding: 0.08, maxZoom: 1 }), 80);
  }

  return (
    <div className="flex flex-col gap-3">
      <CampaignHeader
        campaignId={campaign.id}
        name={name || t("Untitled campaign")}
        isActive={isActive}
        path={enabled}
        tab={enabled ? "edit" : null}
        hint={
          !enabled
            ? undefined
            : isActive
              ? t("What you see here is what gets sent. Saved changes apply right away.")
              : t("Paused. Once live, it sends what you see here.")
        }
        actions={
          <>
            {message && (
              <span role="status" className={`text-sm font-semibold ${message.tone === "error" ? "text-error" : "text-success"}`}>
                {message.text}
              </span>
            )}
            {!message && !nothingToSave && !derived && <span className="text-xs font-semibold text-warning">{t("Unsaved changes")}</span>}
            <button onClick={toggleActive} disabled={toggling} className={buttonClass.secondary}>
              {isActive ? t("Pause") : t("Go Live")}
            </button>
            {!enabled && (
              <button onClick={toggleEngine} disabled={switching} className={buttonClass.secondary}>
                {t("Switch the steps on")}
              </button>
            )}
            {(enabled || !derived) && (
              <div className="relative">
                <button onClick={() => setMenuOpen((o) => !o)} aria-label={t("More actions")} aria-expanded={menuOpen} className={buttonClass.secondary}>
                  ⋯
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 z-30 mt-1 w-80 max-w-[85vw] rounded-xl border border-border bg-background p-1.5 shadow-xl">
                      {enabled && (
                        <button
                          onClick={() => {
                            setMenuOpen(false);
                            void toggleEngine();
                          }}
                          disabled={switching}
                          className="block w-full rounded-lg px-3 py-2 text-left hover:bg-surface-hover"
                        >
                          <span className="block text-sm font-bold text-foreground">{t("Go back to the simple form")}</span>
                          <span className="block text-xs text-muted">{t("Your steps are kept, but no longer sent.")}</span>
                        </button>
                      )}
                      {!derived && (
                        <button
                          onClick={() => {
                            setMenuOpen(false);
                            resetFromForm();
                          }}
                          className="block w-full rounded-lg px-3 py-2 text-left hover:bg-surface-hover"
                        >
                          <span className="block text-sm font-bold text-error">{t("Replace my steps with the old form")}</span>
                          <span className="block text-xs text-muted">{t("Redraws the canvas. Nothing is replaced until you save.")}</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            <button onClick={save} disabled={saving || nothingToSave} className={buttonClass.primary}>
              {saving ? t("Saving…") : t("Save")}
            </button>
          </>
        }
      />

      {!enabled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {justCreated && (
            <strong className="mb-1 block">
              {t("Campaign created, paused. To finish: add your steps, click Save, then “Switch the steps on”, then “Go Live”.")}
            </strong>
          )}
          {derived
            ? t("Drawn from this campaign's current settings. Nothing is saved until you click Save.")
            : t("Draft: the campaign keeps sending exactly as before until the step engine is switched on.")}{" "}
          <a href={`/campaigns/${campaign.id}/edit`} className="font-bold underline">
            {t("Back to the form")}
          </a>
        </div>
      )}
      {stallsAfterComment && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
          {t("After a comment, Instagram allows a single message until the person taps or replies. Add a button to the first message so the next steps can follow.")}
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="relative flex h-[62vh] min-h-[520px] w-full overflow-hidden rounded-2xl border border-border bg-background lg:min-w-0 lg:flex-1 lg:h-[calc(100dvh-15rem)]">
          <div
            className={
              wide
                ? "hidden"
                : selected
                  ? "absolute inset-y-0 left-0 z-20 w-[320px] max-w-[88%] border-r border-border bg-background shadow-xl lg:static lg:w-[300px] lg:shrink-0 lg:shadow-none"
                  : "hidden w-[300px] shrink-0 border-r border-border bg-background lg:block"
            }
          >
            {selected ? (
              <FlowInspector
                step={selected}
                campaigns={data.otherCampaigns ?? []}
                title={labels.get(selected.id) ?? ""}
                onChange={replaceStep}
                onDelete={() => deleteSteps([selected.id])}
                onClose={() => setSelectedId(null)}
                editTriggerHref={`/campaigns/${campaign.id}/edit`}
                triggerContent={
                  enabled ? (
                    <TriggerPanel
                      name={name}
                      onName={(v) => {
                        setName(v);
                        setTriggerDirty(true);
                        setMessage(null);
                      }}
                      accounts={accounts}
                      accountId={accountId}
                      onAccount={(id) => {
                        setAccountId(id);
                        changeTrigger({ postId: null, postUrl: null });
                      }}
                      value={triggerValue}
                      onChange={changeTrigger}
                      usedPosts={usedPosts}
                    />
                  ) : undefined
                }
              />
            ) : (
              <div className="p-5 text-sm text-muted">
                <p className="text-base font-extrabold text-foreground">{t("Click a card to edit it")}</p>
                <p className="mt-2">{t("Its settings open here, and the phone shows what the person receives.")}</p>
              </div>
            )}
          </div>

          <div className="relative min-w-0 flex-1 bg-surface">
            <FlowStatsContext.Provider value={stats}>
            <TriggerSummaryContext.Provider value={trigger}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onConnectEnd={onConnectEnd}
                onNodeClick={() => {
                  setWide(false);
                  setPreviewMode("step");
                }}
                onPaneClick={() => {
                  setMenu(null);
                  setSelectedId(null);
                  setSelectedEdge(null);
                }}
                minZoom={0.2}
                maxZoom={1.5}
                deleteKeyCode={["Backspace", "Delete"]}
              >
                <Background gap={20} color="#cfc9de" />
                <Controls showInteractive={false} position="bottom-left" />
                <MiniMap pannable zoomable position="bottom-right" className="!hidden xl:!block" />
              </ReactFlow>
            </TriggerSummaryContext.Provider>
            </FlowStatsContext.Provider>

            <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap justify-between gap-2">
              <button onClick={toggleWide} aria-pressed={wide} className={`${buttonClass.secondary} pointer-events-auto shadow-sm`}>
                {wide ? t("Show the settings") : t("See all the steps")}
              </button>
              <button onClick={openAddMenuFromToolbar} className={`${buttonClass.secondary} pointer-events-auto shadow-sm`}>
                + {t("Add a step")}
              </button>
            </div>

            {selectedEdge && (
              <button
                onClick={() => onEdgesChange([{ type: "remove", id: selectedEdge }])}
                className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-lg bg-white px-3 py-1.5 text-sm text-error shadow"
              >
                {t("Remove this arrow")}
              </button>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-2 lg:w-[300px] lg:overflow-y-auto lg:overflow-x-hidden lg:h-[calc(100dvh-15rem)] lg:min-h-[520px]">
          <p className="self-start text-sm font-bold text-foreground">{t("Phone preview")}</p>
          <div className="flex w-full gap-1 rounded-xl border border-border bg-background p-1">
            {(["step", "sim"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                disabled={mode === "step" && !selected}
                aria-pressed={shownPreview === mode}
                onClick={() => setPreviewMode(mode)}
                className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-bold disabled:opacity-40 ${
                  shownPreview === mode ? "bg-accent text-white" : "text-muted hover:text-foreground"
                }`}
              >
                {mode === "step" ? t("This step") : t("Try the steps")}
              </button>
            ))}
          </div>
          {/* Scaled down on short screens so the whole phone stays in view. */}
          <div className="flex w-full flex-col items-center lg:[@media(max-height:1000px)]:[zoom:0.84]">
          {shownPreview === "step" && selected && (
            <StepPreview
              step={selected}
              username={username}
              avatarUrl={avatarUrl}
              keyword={keywordSample}
              publicReply={
                !triggerValue.publicReplyEnabled
                  ? ""
                  : triggerValue.publicReplySource === "library"
                    ? replyLibrary[0] ?? ""
                    : triggerValue.publicReplyMessages.find((m) => m.trim()) ?? ""
              }
            />
          )}
          {/* Kept mounted so switching tabs does not restart the simulation. */}
          <div className={shownPreview === "sim" ? "" : "hidden"}>
            <FlowPreview key={previewKey} flow={flow} username={username} avatarUrl={avatarUrl} keyword={keywordSample} />
          </div>
          </div>
        </div>
      </div>

      {menu && (
        <div
          className="fixed z-50 w-56 rounded-xl border border-border bg-white p-1.5 shadow-xl"
          style={{ left: Math.min(menu.x, window.innerWidth - 240), top: Math.min(menu.y, window.innerHeight - 300) }}
        >
          <p className="px-2 py-1 text-[11px] uppercase tracking-wide text-muted">{t("New step")}</p>
          {ADDABLE_STEPS.map((type) => (
            <button
              key={type}
              onClick={() => addStep(type, menu)}
              className="block w-full rounded-lg px-2 py-1.5 text-left text-sm text-foreground hover:bg-surface"
            >
              {t(STEP_TITLES[type])}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function FlowEditor({ campaignId }: { campaignId: string }) {
  const { t } = useI18n();
  const [data, setData] = useState<Loaded | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const json = (url: string) => fetch(url, { cache: "no-store" }).then((r) => r.json());
    Promise.all([
      json(`/api/automations/flow?id=${campaignId}`),
      json("/api/automations"),
      json("/api/dashboard/stats").catch(() => null),
    ])
      .then(([flowPayload, list, dashboard]) => {
        if (cancelled) return;
        if (!flowPayload.success) return setError(flowPayload.error || "Error");
        const others: CampaignRecord[] = list.success ? list.data : [];
        const record = others.find((c) => c.id === campaignId);
        if (!record) return setError(list.error || "Error");
        setSettings({ record, others, accounts: dashboard?.success ? dashboard.data.instagramAccounts ?? [] : [] });
        setData(flowPayload.data);
      })
      .catch(() => !cancelled && setError("Error"));
    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  if (error) return <p className="text-sm text-error">{error}</p>;
  if (!data || !settings) return <p className="text-sm text-muted">{t("Loading…")}</p>;

  return (
    <ReactFlowProvider>
      <Editor data={data} settings={settings} onSaved={(savedAt) => setData((d) => (d ? { ...d, flowSavedAt: savedAt } : d))} />
    </ReactFlowProvider>
  );
}
