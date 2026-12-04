import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { BackendHealthStatus, HandoffStage } from "../types/hypothesis";

interface HeaderBarProps {
  handoffStage: HandoffStage;
  health: BackendHealthStatus | null;
  geminiError?: string | null;
  onLoadSample: () => void;
  onSelectCustom: () => void;
  onResetSession: () => void;
  onOpenStatusModal: () => void;
}

function getStageDisplay(
  stage: HandoffStage,
  geminiConfigured?: boolean
): { label: string; colorClass: string } {
  switch (stage) {
    case "sample_loaded":
      return { label: "Sample Loaded · Ready", colorClass: "text-slate-200" };
    case "gemini_collecting":
      return { label: "Gemini Processing Request…", colorClass: "text-sky-300" };
    case "direct_python_running":
      return { label: "Direct Python Executing…", colorClass: "text-sky-300" };
    case "direct_python_only":
      return { label: "✓ Direct Python Verified", colorClass: "text-teal-300" };
    case "direct_python_with_gemini":
      return { label: "✓ Direct Python + Gemini Verified", colorClass: "text-teal-300" };
    case "agentic_python_only":
      return { label: "Python Verified · Gemini Retry Needed", colorClass: "text-amber-300" };
    case "agentic_completed":
      return { label: "✓ Agentic Handoff Verified", colorClass: "text-teal-300" };
    case "python_error":
      return { label: "✖ Python Runtime Error", colorClass: "text-rose-300" };
    case "gemini_error":
      return {
        label:
          geminiConfigured === false
            ? "✖ Gemini Key Missing"
            : "✖ Gemini API Error",
        colorClass: "text-amber-300",
      };
    default:
      return { label: "Custom Inputs · Idle", colorClass: "text-slate-300" };
  }
}

export function HeaderBar({
  handoffStage,
  health,
  geminiError,
  onLoadSample,
  onSelectCustom,
  onResetSession,
  onOpenStatusModal,
}: HeaderBarProps) {
  const stageInfo = getStageDisplay(handoffStage, health?.geminiConfigured);
  const pythonStatus = health?.pythonStatus ?? "initializing";
  const statusLabel = health?.statusLabel ?? "Initializing Python Environment";
  const showGeminiAlertBadge =
    Boolean(health && !health.geminiConfigured) ||
    health?.geminiStatus === "error" ||
    Boolean(geminiError);
  const geminiBadgeLabel =
    health && !health.geminiConfigured
      ? "Gemini Key Missing"
      : health?.geminiStatusLabel || "Gemini API Error";

  const statusBadgeClass =
    pythonStatus === "ready"
      ? "border-teal-400/35 bg-teal-950/60 text-teal-200 hover:bg-teal-900/70"
      : pythonStatus === "unavailable"
        ? "border-rose-400/45 bg-rose-950/60 text-rose-200 hover:bg-rose-900/70"
        : "border-sky-400/35 bg-sky-950/60 text-sky-200 hover:bg-sky-900/70";

  return (
    <header className="shrink-0 border-b border-[#0d1f33] bg-[#142B45] px-4 py-3 text-white">
      <div className="flex w-full max-w-none flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/10 text-sky-300"
            aria-hidden="true"
          >
            <BarChart3 className="h-5 w-5" />
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-white whitespace-nowrap">
              AGENT HYPO
            </h1>
            <span className="text-sm font-normal text-slate-300 whitespace-nowrap">
              One-Sample Hypothesis Testing Assistant
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`mr-2 text-xs font-medium font-mono whitespace-nowrap ${stageInfo.colorClass}`}
            aria-live="polite"
          >
            {stageInfo.label}
          </span>

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="h-3.5 w-3.5 text-sky-200" />
            Load Sample Test Case
          </button>

          <button
            type="button"
            onClick={onSelectCustom}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-sky-200" />
            Custom Test Inputs
          </button>

          <button
            type="button"
            onClick={onResetSession}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-sky-200" />
            Reset Session
          </button>

          {showGeminiAlertBadge && (
            <button
              type="button"
              onClick={onOpenStatusModal}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/45 bg-amber-950/60 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-900/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={
                geminiError ||
                health?.lastGeminiError ||
                "Inspect Gemini API configuration and status"
              }
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>{geminiBadgeLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenStatusModal}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${statusBadgeClass}`}
            title={
              health?.statusDetail ||
              "Inspect Python, NumPy, SciPy, and Gemini runtime status"
            }
            aria-live="polite"
          >
            {pythonStatus === "ready" ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-teal-300" />
            ) : pythonStatus === "unavailable" ? (
              <AlertTriangle className="h-3.5 w-3.5 text-rose-300" />
            ) : (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
            )}
            <span>{statusLabel}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
