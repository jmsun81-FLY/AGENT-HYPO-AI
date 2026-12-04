import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Play } from "lucide-react";
import type {
  HypothesisTestInputs,
  PythonInitStatus,
  TestDirection,
} from "../../types/hypothesis";

interface InputsTabProps {
  inputs: HypothesisTestInputs;
  isExecuting: boolean;
  isVerified: boolean;
  validationError: string | null;
  pythonStatus: PythonInitStatus;
  pythonStatusLabel: string;
  canExecutePython: boolean;
  onChange: (next: HypothesisTestInputs) => void;
  onRunTest: () => void;
  onLoadSample: () => void;
  onClearCustom: () => void;
}

export function InputsTab({
  inputs,
  isExecuting,
  isVerified,
  validationError,
  pythonStatus,
  pythonStatusLabel,
  canExecutePython,
  onChange,
  onRunTest,
  onLoadSample,
  onClearCustom,
}: InputsTabProps) {
  const isOneTailed = inputs.test_direction !== "two-tailed";

  const handleTailModeChange = (mode: "one-tailed" | "two-tailed") => {
    if (mode === "two-tailed") {
      onChange({ ...inputs, test_direction: "two-tailed" });
    } else {
      const nextDir: TestDirection =
        inputs.test_direction === "left-tailed" ? "left-tailed" : "right-tailed";
      onChange({ ...inputs, test_direction: nextDir });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canExecutePython || isExecuting) return;
    onRunTest();
  };

  const runButtonDisabled = isExecuting || !canExecutePython;
  const runButtonLabel = isExecuting
    ? "Running Test…"
    : canExecutePython
      ? "Run Test"
      : pythonStatus === "unavailable"
        ? "Python Engine Unavailable"
        : `${pythonStatusLabel}…`;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {validationError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <div>
            <span className="font-semibold">Input Validation Error: </span>
            <span>{validationError}</span>
          </div>
        </div>
      )}

      {!canExecutePython && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs ${
            pythonStatus === "unavailable"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-sky-200 bg-sky-50 text-sky-900"
          }`}
        >
          {pythonStatus === "unavailable" ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          ) : (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[#2563EB]" />
          )}
          <div>
            <span className="font-semibold">{pythonStatusLabel}: </span>
            <span>
              {pythonStatus === "unavailable"
                ? "Statistical execution is disabled until Python + SciPy setup succeeds."
                : "Statistical execution is temporarily paused while NumPy and SciPy are being prepared."}
            </span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="variable_name"
            className="block text-[14px] font-medium text-slate-700"
          >
            Variable Name
          </label>
          <input
            id="variable_name"
            type="text"
            value={inputs.variable_name}
            onChange={(e) => onChange({ ...inputs, variable_name: e.target.value })}
            placeholder="e.g., Monthly milk consumption"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
          />
        </div>

        <div>
          <label
            htmlFor="variable_description"
            className="block text-[14px] font-medium text-slate-700"
          >
            Variable Description
          </label>
          <input
            id="variable_description"
            type="text"
            value={inputs.variable_description}
            onChange={(e) =>
              onChange({ ...inputs, variable_description: e.target.value })
            }
            placeholder="e.g., Monthly milk consumption per respondent"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="sample_size"
            className="block text-[14px] font-medium text-slate-700"
          >
            Sample Size (n)
          </label>
          <input
            id="sample_size"
            type="number"
            step="1"
            value={inputs.sample_size}
            onChange={(e) => onChange({ ...inputs, sample_size: e.target.value })}
            placeholder="e.g., 40"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
          />
        </div>

        <div>
          <label
            htmlFor="sample_mean"
            className="block text-[14px] font-medium text-slate-700"
          >
            Sample Mean (x̄)
          </label>
          <input
            id="sample_mean"
            type="number"
            step="any"
            value={inputs.sample_mean}
            onChange={(e) => onChange({ ...inputs, sample_mean: e.target.value })}
            placeholder="e.g., 4.724"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
          />
        </div>

        <div>
          <label
            htmlFor="hypothesized_mean"
            className="block text-[14px] font-medium text-slate-700"
          >
            Hypothesized Population Mean (μ₀)
          </label>
          <input
            id="hypothesized_mean"
            type="number"
            step="any"
            value={inputs.hypothesized_mean}
            onChange={(e) =>
              onChange({ ...inputs, hypothesized_mean: e.target.value })
            }
            placeholder="e.g., 4"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span className="block text-[14px] font-medium text-slate-700">
            Population Standard Deviation (σ)
          </span>
          <div className="mt-1 grid grid-cols-2 gap-1 rounded-md border border-teal-200/80 bg-teal-50/50 p-1">
            <button
              type="button"
              onClick={() => onChange({ ...inputs, pop_std_known: false })}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                !inputs.pop_std_known
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-slate-700 hover:text-[#0F766E]"
              }`}
            >
              Unknown (T-Test)
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...inputs, pop_std_known: true })}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                inputs.pop_std_known
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-slate-700 hover:text-[#0F766E]"
              }`}
            >
              Known (Z-Test)
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="std_dev"
            className="block text-[14px] font-medium text-slate-700"
          >
            {inputs.pop_std_known
              ? "Population Standard Deviation (σ)"
              : "Sample Standard Deviation (s)"}
          </label>
          <input
            id="std_dev"
            type="number"
            step="any"
            value={inputs.std_dev}
            onChange={(e) => onChange({ ...inputs, std_dev: e.target.value })}
            placeholder="e.g., 1.579"
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span className="block text-[14px] font-medium text-slate-700">
            Test Type
          </span>
          <div className="mt-1 grid grid-cols-2 gap-1 rounded-md border border-teal-200/80 bg-teal-50/50 p-1">
            <button
              type="button"
              onClick={() => handleTailModeChange("one-tailed")}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isOneTailed
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-slate-700 hover:text-[#0F766E]"
              }`}
            >
              One-tailed Test
            </button>
            <button
              type="button"
              onClick={() => handleTailModeChange("two-tailed")}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                !isOneTailed
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "text-slate-700 hover:text-[#0F766E]"
              }`}
            >
              Two-tailed Test
            </button>
          </div>
        </div>

        <div>
          <span className="block text-[14px] font-medium text-slate-700">
            Significance Level (α)
          </span>
          <div className="mt-1 flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
              0.05
            </span>
            <span className="text-xs text-slate-500">Fixed (95% confidence)</span>
          </div>
        </div>
      </div>

      {isOneTailed ? (
        <div className="space-y-2">
          <span className="block text-[14px] font-medium text-slate-700">
            Null Hypothesis Direction (One-Tailed)
          </span>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-xs transition-colors ${
                inputs.test_direction === "right-tailed"
                  ? "border-[#2563EB] bg-blue-50/75 text-slate-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="one_tailed_direction"
                checked={inputs.test_direction === "right-tailed"}
                onChange={() =>
                  onChange({ ...inputs, test_direction: "right-tailed" })
                }
                className="mt-0.5 accent-[#2563EB]"
              />
              <div>
                <div className="text-[13px] font-semibold text-slate-900">
                  H₀: μ ≤ μ₀ (Right-tailed)
                </div>
                <div className="mt-0.5 text-slate-600">
                  Null: population mean is less than or equal to hypothesized mean.
                  Alternative: Hₐ: μ &gt; μ₀.
                </div>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-xs transition-colors ${
                inputs.test_direction === "left-tailed"
                  ? "border-[#2563EB] bg-blue-50/75 text-slate-900"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="one_tailed_direction"
                checked={inputs.test_direction === "left-tailed"}
                onChange={() =>
                  onChange({ ...inputs, test_direction: "left-tailed" })
                }
                className="mt-0.5 accent-[#2563EB]"
              />
              <div>
                <div className="text-[13px] font-semibold text-slate-900">
                  H₀: μ ≥ μ₀ (Left-tailed)
                </div>
                <div className="mt-0.5 text-slate-600">
                  Null: population mean is greater than or equal to hypothesized mean.
                  Alternative: Hₐ: μ &lt; μ₀.
                </div>
              </div>
            </label>
          </div>
        </div>
      ) : (
        <div className="rounded-md border border-teal-200/80 bg-teal-50/50 px-3.5 py-2.5 text-[13px] text-slate-700">
          <span className="font-semibold text-[#0F766E]">Two-tailed formulation: </span>
          H₀: μ = μ₀ vs. Hₐ: μ ≠ μ₀ (evaluates deviations in either direction at α = 0.05).
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLoadSample}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            Load Sample Test Case
          </button>
          <button
            type="button"
            onClick={onClearCustom}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            Clear Inputs
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col items-end text-right">
            <span className="text-[11px] font-medium text-slate-500">
              Powered by Python + SciPy
            </span>
            {isVerified && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E]">
                <CheckCircle2 className="h-3 w-3" />
                Verified by Python
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={runButtonDisabled}
            title="Execute deterministic Python + SciPy engine (Powered by Python + SciPy)"
            className="inline-flex items-center gap-2 rounded-md bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shadow-xs cursor-pointer"
          >
            {!canExecutePython && pythonStatus !== "unavailable" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {runButtonLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
