import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Code2,
  GripVertical,
  Loader2,
  RotateCw,
} from "lucide-react";
import { HeaderBar } from "./components/HeaderBar";
import { ChatPanel } from "./components/ChatPanel";
import { WorkspacePanel } from "./components/WorkspacePanel";
import { ConclusionsPanel } from "./components/ConclusionsPanel";
import { BackendStatusModal } from "./components/BackendStatusModal";
import {
  DEFAULT_SAMPLE_INPUTS,
  EMPTY_CUSTOM_INPUTS,
  type BackendHealthStatus,
  type ChatMessage,
  type ExecutionMode,
  type HandoffStage,
  type HypothesisTestInputs,
  type PythonHypothesisResult,
  type TestDirection,
  type WorkspaceTab,
} from "./types/hypothesis";

const OPENING_MESSAGE_TEXT =
  "Hi, I am AGENT HYPO. I have a sample test case ready for hypothesis testing. Would you like me to run it?";

const DEFAULT_WIDTHS: [number, number, number] = [30, 35, 35];
const MIN_LEFT_PCT = 22;
const MIN_MID_PCT = 25;
const MIN_RIGHT_PCT = 24;

function formatTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function createInitialMessages(): ChatMessage[] {
  return [
    {
      id: "opening-msg",
      role: "assistant",
      content: OPENING_MESSAGE_TEXT,
      timestamp: formatTime(),
    },
  ];
}

export default function App() {
  const [inputs, setInputs] = useState<HypothesisTestInputs>(DEFAULT_SAMPLE_INPUTS);
  const [lastExecutedInputs, setLastExecutedInputs] =
    useState<HypothesisTestInputs | null>(null);
  const [pythonResult, setPythonResult] = useState<PythonHypothesisResult | null>(
    null
  );
  const [interpretation, setInterpretation] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [resultVersion, setResultVersion] = useState(0);

  const [messages, setMessages] = useState<ChatMessage[]>(createInitialMessages);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("inputs");
  const [mobilePanel, setMobilePanel] = useState<"chat" | "analysis" | "conclusions">(
    "chat"
  );
  const [tabletRightPanel, setTabletRightPanel] = useState<"analysis" | "conclusions">(
    "analysis"
  );

  const [handoffStage, setHandoffStage] = useState<HandoffStage>("sample_loaded");
  const [executionMode, setExecutionMode] = useState<ExecutionMode>("none");
  const [handoff1Succeeded, setHandoff1Succeeded] = useState(false);
  const [handoff2Succeeded, setHandoff2Succeeded] = useState(false);

  const [isSendingChat, setIsSendingChat] = useState(false);
  const [isExecutingPython, setIsExecutingPython] = useState(false);
  const [isInterpreting, setIsInterpreting] = useState(false);

  const [health, setHealth] = useState<BackendHealthStatus | null>(null);
  const [isLoadingHealth, setIsLoadingHealth] = useState(false);
  const [isRetryingPython, setIsRetryingPython] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);

  const [panelWidths, setPanelWidths] = useState<[number, number, number]>(
    DEFAULT_WIDTHS
  );
  const [draggingDivider, setDraggingDivider] = useState<null | 1 | 2>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!draggingDivider) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;

      const cursorPct = ((e.clientX - rect.left) / rect.width) * 100;

      setPanelWidths(([curLeft, curMid, curRight]) => {
        if (draggingDivider === 1) {
          const maxLeft = 100 - curRight - MIN_MID_PCT;
          const nextLeft = Math.min(maxLeft, Math.max(MIN_LEFT_PCT, cursorPct));
          const roundedLeft = Math.round(nextLeft * 10) / 10;
          const roundedMid = Math.round((100 - curRight - roundedLeft) * 10) / 10;
          return [roundedLeft, roundedMid, curRight];
        } else {
          const maxMid = 100 - curLeft - MIN_RIGHT_PCT;
          const nextMid = Math.min(maxMid, Math.max(MIN_MID_PCT, cursorPct - curLeft));
          const roundedMid = Math.round(nextMid * 10) / 10;
          const roundedRight = Math.round((100 - curLeft - roundedMid) * 10) / 10;
          return [curLeft, roundedMid, roundedRight];
        }
      });
    };

    const handlePointerUp = () => {
      setDraggingDivider(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [draggingDivider]);

  const fetchHealth = useCallback(async () => {
    setIsLoadingHealth(true);
    try {
      const res = await fetch("/api/health");
      if (res.ok) {
        const data = (await res.json()) as BackendHealthStatus;
        setHealth(data);
      }
    } catch {
      setHealth({
        ok: false,
        geminiConfigured: false,
        geminiStatus: "error",
        geminiStatusLabel: "Server Unreachable",
        pythonMode: "local_python_cli",
        pythonStatus: "unavailable",
        statusLabel: "Python Engine Unavailable",
        pythonAvailable: false,
        pythonVersion: null,
        numpyAvailable: false,
        numpyVersion: null,
        scipyAvailable: false,
        scipyVersion: null,
        pythonExecutable: null,
        venvPath: null,
        backendEndpointConfigured: false,
        canRetry: true,
        error: "Unable to reach application server /api/health endpoint.",
      });
    } finally {
      setIsLoadingHealth(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

  const pythonStatus = health?.pythonStatus ?? "initializing";
  const pythonStatusLabel = health?.statusLabel ?? "Initializing Python Environment";
  const canExecutePython = health?.pythonStatus === "ready";
  const isPythonBusy =
    !health ||
    health.pythonStatus === "initializing" ||
    health.pythonStatus === "installing";

  useEffect(() => {
    if (!isPythonBusy) return;
    const timer = window.setInterval(() => {
      void fetchHealth();
    }, 1200);
    return () => window.clearInterval(timer);
  }, [isPythonBusy, fetchHealth]);

  const handleRetryPythonSetup = async () => {
    if (isRetryingPython) return;
    setIsRetryingPython(true);
    try {
      const res = await fetch("/api/python/retry", { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as BackendHealthStatus;
        setHealth(data);
      } else {
        await fetchHealth();
      }
    } catch {
      await fetchHealth();
    } finally {
      setIsRetryingPython(false);
    }
  };

  const isStale =
    pythonResult?.status === "success" &&
    lastExecutedInputs !== null &&
    JSON.stringify(inputs) !== JSON.stringify(lastExecutedInputs);

  const handleInputsChange = (next: HypothesisTestInputs) => {
    setInputs(next);
    setValidationError(null);
  };

  const resetExecutionTracking = (nextStage: HandoffStage) => {
    setLastExecutedInputs(null);
    setPythonResult(null);
    setInterpretation(null);
    setValidationError(null);
    setGeminiError(null);
    setExecutionMode("none");
    setHandoff1Succeeded(false);
    setHandoff2Succeeded(false);
    setResultVersion(0);
    setHandoffStage(nextStage);
  };

  const handleLoadSample = () => {
    setInputs(DEFAULT_SAMPLE_INPUTS);
    resetExecutionTracking("sample_loaded");
    setActiveTab("inputs");
    setTabletRightPanel("analysis");
  };

  const handleSelectCustom = () => {
    setInputs(EMPTY_CUSTOM_INPUTS);
    resetExecutionTracking("idle");
    setActiveTab("inputs");
    setTabletRightPanel("analysis");
  };

  const handleResetSession = () => {
    setInputs(DEFAULT_SAMPLE_INPUTS);
    resetExecutionTracking("sample_loaded");
    setMessages(createInitialMessages());
    setActiveTab("inputs");
    setTabletRightPanel("analysis");
    setMobilePanel("chat");
  };

  const requestInterpretationForResult = async (
    result: PythonHypothesisResult,
    modeOverride?: ExecutionMode
  ) => {
    const activeMode = modeOverride ?? executionMode;
    setIsInterpreting(true);
    setGeminiError(null);

    try {
      const res = await fetch("/api/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ result }),
      });
      const data = (await res.json()) as {
        interpretation?: string;
        error?: string;
      };

      if (!res.ok || data.error || !data.interpretation) {
        const friendlyMsg =
          data.error ||
          "Gemini is temporarily unavailable. Your verified Python results remain preserved.";
        setGeminiError(friendlyMsg);
        setHandoff2Succeeded(false);
        setHandoffStage(
          activeMode === "agentic_handoff"
            ? "agentic_python_only"
            : "direct_python_only"
        );
        return;
      }

      setInterpretation(data.interpretation);
      setHandoff2Succeeded(true);
      setHandoffStage(
        activeMode === "agentic_handoff"
          ? "agentic_completed"
          : "direct_python_with_gemini"
      );
    } catch {
      setGeminiError(
        "Unable to reach Gemini right now. Your verified Python results remain preserved."
      );
      setHandoff2Succeeded(false);
      setHandoffStage(
        activeMode === "agentic_handoff"
          ? "agentic_python_only"
          : "direct_python_only"
      );
    } finally {
      setIsInterpreting(false);
    }
  };

  const handleRunDirectPythonTest = async () => {
    if (!canExecutePython) return;
    setValidationError(null);
    setGeminiError(null);
    setIsExecutingPython(true);
    setExecutionMode("direct_python");
    setHandoff1Succeeded(false);
    setHandoff2Succeeded(false);
    setHandoffStage("direct_python_running");
    setInterpretation(null);

    try {
      const res = await fetch("/api/run-python", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inputs }),
      });
      const data = (await res.json()) as { result: PythonHypothesisResult };
      const result = data.result;

      if (!res.ok || result.status === "error") {
        setValidationError(result.error || "Python execution failed.");
        setPythonResult(result);
        setHandoffStage("python_error");
        return;
      }

      // Direct Python succeeded independently of Gemini
      setPythonResult(result);
      setLastExecutedInputs(inputs);
      setResultVersion((v) => v + 1);
      setHandoffStage("direct_python_only");
      setActiveTab("python");

      // Enrich with Gemini Handoff 2 interpretation (preserves Python results if unavailable)
      await requestInterpretationForResult(result, "direct_python");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setValidationError(`Server communication error: ${msg}`);
      setHandoffStage("python_error");
    } finally {
      setIsExecutingPython(false);
    }
  };

  const handleSendChatMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: formatTime(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setIsSendingChat(true);
    setValidationError(null);
    setGeminiError(null);
    setHandoffStage("gemini_collecting");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          currentInputs: inputs,
          latestPythonResult: pythonResult,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        interpretation?: string | null;
        geminiError?: string | null;
        modelUsed?: string;
        error?: string;
        handoff?: {
          handoff1Succeeded: boolean;
          pythonSucceeded: boolean;
          handoff2Succeeded: boolean;
          stage: "agentic_completed" | "agentic_python_only" | "python_error";
          toolName: string;
          modelUsed?: string;
          requestedArgs: Record<string, unknown>;
          pythonResult: PythonHypothesisResult;
        } | null;
      };

      if (!res.ok || data.error) {
        const friendlyErr =
          data.error ||
          "Gemini API request could not be completed. You can still run the test directly in Python from the Inputs tab.";
        setGeminiError(friendlyErr);
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: friendlyErr,
            timestamp: formatTime(),
          },
        ]);
        if (pythonResult?.status === "success" && !isStale) {
          setHandoffStage(
            executionMode === "agentic_handoff"
              ? handoff2Succeeded
                ? "agentic_completed"
                : "agentic_python_only"
              : handoff2Succeeded
                ? "direct_python_with_gemini"
                : "direct_python_only"
          );
        } else {
          setHandoffStage("gemini_error");
        }
        return;
      }

      let handoffTrace: ChatMessage["handoffTrace"] | undefined;

      if (data.handoff) {
        const pyRes = data.handoff.pythonResult;
        setExecutionMode("agentic_handoff");
        setHandoff1Succeeded(Boolean(data.handoff.handoff1Succeeded));
        setPythonResult(pyRes);

        if (pyRes.status === "success" && pyRes.inputs) {
          const syncedInputs: HypothesisTestInputs = {
            variable_name: pyRes.inputs.variable_name,
            variable_description: pyRes.inputs.variable_description,
            sample_size: pyRes.inputs.sample_size,
            sample_mean: pyRes.inputs.sample_mean,
            hypothesized_mean: pyRes.inputs.hypothesized_mean,
            pop_std_known: pyRes.inputs.pop_std_known,
            std_dev: pyRes.inputs.std_dev,
            test_direction: pyRes.inputs.test_direction as TestDirection,
            alpha: 0.05,
          };
          setInputs(syncedInputs);
          setLastExecutedInputs(syncedInputs);
          setResultVersion((v) => v + 1);
          setActiveTab("python");

          if (data.handoff.handoff2Succeeded && data.interpretation) {
            setInterpretation(data.interpretation);
            setHandoff2Succeeded(true);
            setGeminiError(null);
            setHandoffStage("agentic_completed");
          } else {
            setInterpretation(null);
            setHandoff2Succeeded(false);
            setGeminiError(
              data.geminiError ||
                "Gemini interpretation is temporarily unavailable. Your Python results are preserved."
            );
            setHandoffStage("agentic_python_only");
          }

          handoffTrace = {
            toolName: data.handoff.toolName,
            testType: pyRes.test_type,
            direction: pyRes.test_direction,
            status: "executed",
            scipyAvailable: pyRes.engine?.scipy_available,
            modelUsed: data.handoff.modelUsed ?? data.modelUsed,
            handoff2Succeeded: data.handoff.handoff2Succeeded,
          };
        } else {
          setValidationError(pyRes.error || "Python validation error.");
          setHandoff2Succeeded(false);
          setHandoffStage("python_error");
          handoffTrace = {
            toolName: data.handoff.toolName,
            status: "error",
            modelUsed: data.handoff.modelUsed ?? data.modelUsed,
            handoff2Succeeded: data.handoff.handoff2Succeeded,
          };
        }
      } else {
        if (pythonResult?.status === "success" && !isStale) {
          if (executionMode === "agentic_handoff") {
            setHandoffStage(
              handoff2Succeeded ? "agentic_completed" : "agentic_python_only"
            );
          } else if (executionMode === "direct_python") {
            setHandoffStage(
              handoff2Succeeded ? "direct_python_with_gemini" : "direct_python_only"
            );
          }
        } else {
          setHandoffStage("sample_loaded");
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: data.reply || "Response received.",
          timestamp: formatTime(),
          handoffTrace,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            "Unable to reach the server right now. You can still run calculations directly in Python from the Inputs tab.",
          timestamp: formatTime(),
        },
      ]);
      if (pythonResult?.status !== "success" || isStale) {
        setHandoffStage("gemini_error");
      }
    } finally {
      setIsSendingChat(false);
    }
  };

  const inputsReady =
    inputs.variable_name.trim() !== "" &&
    String(inputs.sample_size).trim() !== "" &&
    String(inputs.sample_mean).trim() !== "" &&
    String(inputs.hypothesized_mean).trim() !== "" &&
    String(inputs.std_dev).trim() !== "";
  const pythonDone = pythonResult?.status === "success" && !isStale;
  const h1Done =
    executionMode === "agentic_handoff" && handoff1Succeeded && !isStale;
  const h2Done = pythonDone && handoff2Succeeded && Boolean(interpretation);

  const [leftPct, midPct, rightPct] = panelWidths;

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-[#F1F5F9] text-slate-900 overflow-x-hidden">
      <HeaderBar
        handoffStage={handoffStage}
        health={health}
        geminiError={geminiError}
        onLoadSample={handleLoadSample}
        onSelectCustom={handleSelectCustom}
        onResetSession={handleResetSession}
        onOpenStatusModal={() => setIsStatusModalOpen(true)}
      />

      <main className="flex w-full max-w-none flex-1 min-h-0 flex-col gap-2.5 px-3 sm:px-4 py-2.5 overflow-hidden">
        {/* Execution Mode & Truthful Handoff Pipeline Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs shadow-xs">
          {executionMode === "direct_python" ? (
            <div className="flex flex-wrap items-center gap-2 text-slate-600">
              <span className="font-semibold text-[#142B45]">
                Direct Python Mode
              </span>
              <span aria-hidden="true" className="text-slate-300">
                |
              </span>
              <span className={inputsReady ? "font-medium text-slate-900" : "text-slate-400"}>
                1. Inputs Confirmed
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              <span className={pythonDone ? "font-medium text-[#0F766E]" : "text-slate-400"}>
                2. Direct Python Executed {pythonDone ? "✓" : ""}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              <span
                className={
                  h2Done
                    ? "font-medium text-[#0F766E]"
                    : isInterpreting
                      ? "font-medium text-[#2563EB]"
                      : geminiError
                        ? "font-medium text-[#D97706]"
                        : "text-slate-400"
                }
              >
                3. Gemini Interpretation{" "}
                {h2Done
                  ? "✓"
                  : isInterpreting
                    ? "(Running…)"
                    : geminiError
                      ? "(Retry Available)"
                      : "(Optional)"}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-slate-600">
              <span className="font-semibold text-[#142B45]">
                Agentic Workflow
              </span>
              <span aria-hidden="true" className="text-slate-300">
                |
              </span>
              <span className={inputsReady ? "font-medium text-slate-900" : "text-slate-400"}>
                1. Inputs Confirmed
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              <span className={h1Done ? "font-medium text-[#0F766E]" : "text-slate-400"}>
                2. Handoff 1 (Gemini → Python) {h1Done ? "✓" : ""}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              <span className={pythonDone ? "font-medium text-[#0F766E]" : "text-slate-400"}>
                3. Python Executed {pythonDone ? "✓" : ""}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              <span
                className={
                  h2Done
                    ? "font-medium text-[#0F766E]"
                    : geminiError && pythonDone
                      ? "font-medium text-[#D97706]"
                      : "text-slate-400"
                }
              >
                4. Handoff 2 (Python → Gemini){" "}
                {h2Done ? "✓" : geminiError && pythonDone ? "(Pending Retry)" : ""}
              </span>
            </div>
          )}

          <div className="flex items-center gap-3">
            {/* Tablet-only (md to lg) right-pane toggle */}
            <div
              className="hidden md:flex lg:hidden items-center gap-1 rounded-md bg-slate-100 p-0.5"
              role="tablist"
              aria-label="Tablet workspace view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tabletRightPanel === "analysis"}
                onClick={() => setTabletRightPanel("analysis")}
                className={`rounded px-2.5 py-1 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  tabletRightPanel === "analysis"
                    ? "bg-[#0F766E] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#0F766E]"
                }`}
              >
                Statistical Analysis
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tabletRightPanel === "conclusions"}
                onClick={() => setTabletRightPanel("conclusions")}
                className={`rounded px-2.5 py-1 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  tabletRightPanel === "conclusions"
                    ? "bg-[#4338CA] text-white shadow-xs"
                    : "text-slate-600 hover:text-[#4338CA]"
                }`}
              >
                Research Conclusions
              </button>
            </div>

            {pythonStatus === "initializing" || pythonStatus === "installing" ? (
              <button
                type="button"
                onClick={() => setIsStatusModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-blue-800 underline-offset-2 hover:underline cursor-pointer"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{pythonStatusLabel}…</span>
              </button>
            ) : pythonStatus === "unavailable" ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsStatusModalOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-900 underline-offset-2 hover:underline cursor-pointer"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-red-700" />
                  <span>Python Engine Unavailable</span>
                </button>
                {!health?.backendEndpointConfigured && (
                  <button
                    type="button"
                    onClick={handleRetryPythonSetup}
                    disabled={isRetryingPython}
                    className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCw
                      className={`h-3 w-3 ${isRetryingPython ? "animate-spin" : ""}`}
                    />
                    {isRetryingPython ? "Retrying…" : "Retry Setup"}
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>

        {pythonStatus === "unavailable" && (
          <div
            role="alert"
            className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" />
              <span className="truncate sm:whitespace-normal">
                <strong className="font-semibold">Python Engine Unavailable:</strong>{" "}
                {health?.error ||
                  "Python 3, NumPy, or SciPy could not be verified automatically in this environment."}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!health?.backendEndpointConfigured && (
                <button
                  type="button"
                  onClick={handleRetryPythonSetup}
                  disabled={isRetryingPython}
                  className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                >
                  <RotateCw
                    className={`h-3 w-3 ${isRetryingPython ? "animate-spin" : ""}`}
                  />
                  {isRetryingPython ? "Retrying…" : "Retry Setup"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsStatusModalOpen(true)}
                className="rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-800 hover:bg-red-100 cursor-pointer"
              >
                Engine Status
              </button>
            </div>
          </div>
        )}

        {health && !health.geminiConfigured && (
          <div
            role="status"
            className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              <span className="truncate sm:whitespace-normal">
                <strong className="font-semibold">Gemini API Key Missing:</strong>{" "}
                GEMINI_API_KEY is not set in this runtime environment. Conversational AI is disabled, while direct Python statistical execution operates independently.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsStatusModalOpen(true)}
              className="rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 shrink-0 cursor-pointer"
            >
              Engine Status
            </button>
          </div>
        )}

        {/* Mobile-only (< md) panel switcher */}
        <div
          className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 md:hidden shrink-0"
          role="tablist"
          aria-label="Dashboard panels"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === "chat"}
            onClick={() => setMobilePanel("chat")}
            className={`rounded-md px-2 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              mobilePanel === "chat"
                ? "bg-[#2563EB] text-white shadow-xs"
                : "text-slate-600"
            }`}
          >
            Assistant
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === "analysis"}
            onClick={() => setMobilePanel("analysis")}
            className={`rounded-md px-2 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              mobilePanel === "analysis"
                ? "bg-[#0F766E] text-white shadow-xs"
                : "text-slate-600"
            }`}
          >
            Analysis
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobilePanel === "conclusions"}
            onClick={() => setMobilePanel("conclusions")}
            className={`rounded-md px-2 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              mobilePanel === "conclusions"
                ? "bg-[#4338CA] text-white shadow-xs"
                : "text-slate-600"
            }`}
          >
            Conclusions
          </button>
        </div>

        {/* Full-Width Three-Panel Desktop Dashboard (30% / 35% / 35% default) */}
        <div
          ref={splitContainerRef}
          style={
            {
              "--left-w": `${leftPct}%`,
              "--mid-w": `${midPct}%`,
              "--right-w": `${rightPct}%`,
            } as React.CSSProperties
          }
          className={`flex flex-1 min-h-0 flex-row items-stretch overflow-hidden ${
            draggingDivider ? "select-none" : ""
          }`}
        >
          {/* Left Panel: AI Conversational Assistant */}
          <div
            className={`min-w-0 flex-col min-h-0 h-full ${
              mobilePanel === "chat" ? "flex w-full" : "hidden"
            } md:flex md:w-[43%] md:shrink-0 md:pr-2.5 lg:pr-0 lg:w-[var(--left-w)]`}
          >
            <ChatPanel
              messages={messages}
              isSending={isSendingChat}
              pythonStatus={pythonStatus}
              pythonStatusLabel={pythonStatusLabel}
              canExecutePython={canExecutePython}
              onSendMessage={handleSendChatMessage}
            />
          </div>

          {/* Draggable Vertical Divider 1 (Left <-> Middle) */}
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Resize assistant and statistical analysis panels"
            aria-valuemin={MIN_LEFT_PCT}
            aria-valuemax={100 - rightPct - MIN_MID_PCT}
            aria-valuenow={Math.round(leftPct)}
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingDivider(1);
            }}
            onDoubleClick={() => setPanelWidths(DEFAULT_WIDTHS)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                setPanelWidths(([l, m, r]) => {
                  const nextL = Math.max(MIN_LEFT_PCT, l - 2);
                  return [nextL, 100 - r - nextL, r];
                });
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                setPanelWidths(([l, m, r]) => {
                  const nextL = Math.min(100 - r - MIN_MID_PCT, l + 2);
                  return [nextL, 100 - r - nextL, r];
                });
              }
            }}
            title="Drag to resize panels (double-click to reset 30 / 35 / 35)"
            className="hidden lg:flex w-2.5 shrink-0 cursor-col-resize items-center justify-center group focus:outline-none"
          >
            <div
              className={`flex h-12 w-1.5 items-center justify-center rounded-sm transition-colors ${
                draggingDivider === 1
                  ? "bg-blue-600 text-white"
                  : "bg-slate-200 text-slate-500 group-hover:bg-blue-200 group-hover:text-blue-700 group-focus-visible:bg-blue-600 group-focus-visible:text-white"
              }`}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </div>
          </div>

          {/* Middle Panel: Statistical Analysis */}
          <div
            className={`min-w-0 flex-col min-h-0 h-full ${
              mobilePanel === "analysis" ? "flex w-full" : "hidden"
            } ${
              tabletRightPanel === "analysis" ? "md:flex md:flex-1" : "md:hidden"
            } lg:flex lg:flex-none lg:w-[var(--mid-w)]`}
          >
            <WorkspacePanel
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              inputs={inputs}
              result={pythonResult}
              resultVersion={resultVersion}
              isExecuting={isExecutingPython}
              isStale={isStale}
              validationError={validationError}
              pythonStatus={pythonStatus}
              pythonStatusLabel={pythonStatusLabel}
              canExecutePython={canExecutePython}
              onChangeInputs={handleInputsChange}
              onRunTest={handleRunDirectPythonTest}
              onLoadSample={handleLoadSample}
              onClearCustom={handleSelectCustom}
            />
          </div>

          {/* Draggable Vertical Divider 2 (Middle <-> Right) */}
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Resize statistical analysis and research conclusions panels"
            aria-valuemin={MIN_MID_PCT}
            aria-valuemax={100 - leftPct - MIN_RIGHT_PCT}
            aria-valuenow={Math.round(midPct)}
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingDivider(2);
            }}
            onDoubleClick={() => setPanelWidths(DEFAULT_WIDTHS)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                setPanelWidths(([l, m, r]) => {
                  const nextM = Math.max(MIN_MID_PCT, m - 2);
                  return [l, nextM, 100 - l - nextM];
                });
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                setPanelWidths(([l, m, r]) => {
                  const nextM = Math.min(100 - l - MIN_RIGHT_PCT, m + 2);
                  return [l, nextM, 100 - l - nextM];
                });
              }
            }}
            title="Drag to resize panels (double-click to reset 30 / 35 / 35)"
            className="hidden lg:flex w-2.5 shrink-0 cursor-col-resize items-center justify-center group focus:outline-none"
          >
            <div
              className={`flex h-12 w-1.5 items-center justify-center rounded-sm transition-colors ${
                draggingDivider === 2
                  ? "bg-blue-600 text-white"
                  : "bg-slate-200 text-slate-500 group-hover:bg-blue-200 group-hover:text-blue-700 group-focus-visible:bg-blue-600 group-focus-visible:text-white"
              }`}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </div>
          </div>

          {/* Right Panel: Research Conclusions */}
          <div
            className={`min-w-0 flex-col min-h-0 h-full ${
              mobilePanel === "conclusions" ? "flex w-full" : "hidden"
            } ${
              tabletRightPanel === "conclusions" ? "md:flex md:flex-1" : "md:hidden"
            } lg:flex lg:flex-1`}
          >
            <ConclusionsPanel
              result={pythonResult}
              resultVersion={resultVersion}
              interpretation={interpretation}
              geminiError={geminiError}
              isExecuting={isExecutingPython}
              isInterpreting={isInterpreting}
              isStale={isStale}
              pythonStatus={pythonStatus}
              pythonStatusLabel={pythonStatusLabel}
              canExecutePython={canExecutePython}
              onRunTest={handleRunDirectPythonTest}
              onRequestInterpretation={() => {
                if (pythonResult) requestInterpretationForResult(pythonResult);
              }}
            />
          </div>
        </div>
      </main>

      <footer className="shrink-0 w-full border-t border-slate-300/80 bg-white px-4 py-1.5">
        <div className="flex flex-col items-center justify-center gap-0.5 text-center leading-tight">
          <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-700">
            <Code2 className="h-3.5 w-3.5 shrink-0 text-[#142B45]" aria-hidden="true" />
            <span>Designed &amp; Developed by Group 4</span>
          </div>
          <p className="text-[11.5px] font-normal text-slate-600">
            Yu Deng · Kuan-Yi Mao · Weisheng Ni · Shuxia Ren · Jiming Sun · Xing Wei · Zhenzhen Yin
          </p>
        </div>
      </footer>

      <BackendStatusModal
        isOpen={isStatusModalOpen}
        health={health}
        geminiError={geminiError}
        loading={isLoadingHealth}
        retrying={isRetryingPython}
        onRefresh={fetchHealth}
        onRetrySetup={handleRetryPythonSetup}
        onClose={() => setIsStatusModalOpen(false)}
      />
    </div>
  );
}
