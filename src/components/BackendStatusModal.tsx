import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCw,
  X,
} from "lucide-react";
import type { BackendHealthStatus, PythonInterpreterSource } from "../types/hypothesis";

interface BackendStatusModalProps {
  isOpen: boolean;
  health: BackendHealthStatus | null;
  geminiError?: string | null;
  loading: boolean;
  retrying: boolean;
  onRefresh: () => void;
  onRetrySetup: () => void;
  onClose: () => void;
}

function formatPythonSourceLabel(source?: PythonInterpreterSource | null): string {
  switch (source) {
    case "env_var":
      return "PYTHON_EXECUTABLE";
    case "path":
      return "System PATH";
    case "standard_path":
      return "Standard OS Path";
    case "standalone_runtime":
      return "Portable Standalone Python";
    case "fastapi_remote":
      return "External FastAPI";
    default:
      return "Local CLI";
  }
}

export function BackendStatusModal({
  isOpen,
  health,
  geminiError,
  loading,
  retrying,
  onRefresh,
  onRetrySetup,
  onClose,
}: BackendStatusModalProps) {
  if (!isOpen) return null;

  const pythonStatus = health?.pythonStatus ?? "initializing";
  const statusLabel = health?.statusLabel ?? "Initializing Python Environment";
  const isBusy =
    pythonStatus === "initializing" ||
    pythonStatus === "installing" ||
    retrying;
  const effectiveGeminiError = geminiError || health?.lastGeminiError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="engine-status-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 id="engine-status-title" className="text-base font-semibold text-slate-900">
            Runtime Architecture &amp; Backend Diagnostics
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            aria-label="Close status dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm text-slate-700 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium text-slate-500">Gemini API (Server-Side)</div>
              <div className="mt-1 flex items-center gap-1.5 font-medium text-slate-900">
                {!health?.geminiConfigured ? (
                  <>
                    <AlertTriangle className="h-4 w-4 text-red-700" />
                    <span>GEMINI_API_KEY missing</span>
                  </>
                ) : effectiveGeminiError ? (
                  <>
                    <AlertTriangle className="h-4 w-4 text-amber-700" />
                    <span>{health.geminiStatusLabel || "Gemini API Error"}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>Configured &amp; Ready</span>
                  </>
                )}
              </div>
              {health?.primaryGeminiModel && (
                <div className="mt-1 font-mono text-[11px] text-slate-600">
                  Primary: {health.primaryGeminiModel}
                  {health.fallbackGeminiModel ? ` · Fallback: ${health.fallbackGeminiModel}` : ""}
                </div>
              )}
              {effectiveGeminiError && (
                <p className="mt-1.5 text-[11px] text-amber-800 break-words">
                  {effectiveGeminiError}
                </p>
              )}
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs font-medium text-slate-500">Python Runtime Status</div>
              <div className="mt-1 flex items-center gap-1.5 font-medium text-slate-900">
                {pythonStatus === "ready" ? (
                  <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />
                ) : pythonStatus === "unavailable" ? (
                  <AlertTriangle className="h-4 w-4 text-red-700" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
                )}
                <span>{statusLabel}</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-600">
                {health?.pythonVersion ? `Python ${health.pythonVersion} · ` : ""}
                {formatPythonSourceLabel(health?.pythonSource)}
              </div>
              {health?.statusDetail && (
                <p className="mt-1 text-[11px] text-slate-600 break-words">
                  {health.statusDetail}
                </p>
              )}
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
              <div className="text-xs font-medium text-slate-500">
                NumPy &amp; SciPy Verification
              </div>
              <div className="mt-1 flex items-start gap-2">
                {pythonStatus === "ready" && health?.scipyAvailable ? (
                  <>
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                    <div className="min-w-0 space-y-1">
                      <span className="font-medium text-slate-900">
                        NumPy {health.numpyVersion || "verified"} &amp; SciPy{" "}
                        {health.scipyVersion || "verified"} active
                      </span>
                      <p className="text-xs text-slate-600">
                        <code className="font-mono text-slate-800">hyp_test_tool3_agent_v2.py</code>{" "}
                        verified imports and health check using the active Python interpreter.
                      </p>
                      {health.pythonExecutable && (
                        <p className="truncate font-mono text-[11px] text-slate-500" title={health.pythonExecutable}>
                          Interpreter: {health.pythonExecutable}
                        </p>
                      )}
                    </div>
                  </>
                ) : pythonStatus === "initializing" || pythonStatus === "installing" ? (
                  <>
                    <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#2563EB]" />
                    <div>
                      <span className="font-medium text-slate-900">{statusLabel}</span>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {health?.statusDetail ||
                          (pythonStatus === "installing"
                            ? "Provisioning an isolated Python + NumPy + SciPy runtime. Statistical execution is temporarily paused until verification completes."
                            : "Searching PYTHON_EXECUTABLE, PATH, and standard locations…")}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900">
                        Python + SciPy runtime unavailable in this container
                      </span>
                      <p className="mt-0.5 text-xs text-slate-600 break-words">
                        {health?.error ||
                          "Python 3 or NumPy/SciPy could not be provisioned automatically. Click Retry Python Setup below or configure an external FastAPI backend via PYTHON_BACKEND_URL."}
                      </p>
                      {health?.searchedLocations && health.searchedLocations.length > 0 && (
                        <p className="mt-1.5 font-mono text-[10.5px] text-slate-500 break-words">
                          Searched: {health.searchedLocations.join(", ")}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {health?.error && pythonStatus === "unavailable" && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <div className="font-semibold">Python Runtime Error Details</div>
              <p className="mt-1 break-words">{health.error}</p>
            </div>
          )}

          <div className="space-y-2 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-900">
              External FastAPI + SciPy Deployment (Recommended for Shared Multi-User Hosting)
            </h3>
            <ol className="list-decimal space-y-2 pl-4 text-xs text-slate-600">
              <li>
                Deploy <code className="font-mono text-slate-800">python_backend/</code> (or run locally) with{" "}
                <code className="font-mono text-slate-800">python_backend/requirements.txt</code>:
                <pre className="mt-1 overflow-x-auto rounded bg-slate-900 p-2 font-mono text-[11px] text-slate-100">
                  cd python_backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
                </pre>
              </li>
              <li>
                Start the FastAPI backend:
                <pre className="mt-1 overflow-x-auto rounded bg-slate-900 p-2 font-mono text-[11px] text-slate-100">
                  uvicorn main:app --host 0.0.0.0 --port 8000
                </pre>
              </li>
              <li>
                Set <code className="font-mono text-slate-800">PYTHON_BACKEND_URL=&quot;https://your-fastapi-url&quot;</code>{" "}
                in your server Secrets / environment variables and restart the app.
              </li>
            </ol>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          {!health?.backendEndpointConfigured && (
            <button
              type="button"
              onClick={onRetrySetup}
              disabled={loading || isBusy}
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
            >
              <RotateCw className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
              {retrying ? "Retrying Setup…" : "Retry Python Setup"}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Status
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
