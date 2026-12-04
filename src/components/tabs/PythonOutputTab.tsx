import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Play,
} from "lucide-react";
import type {
  PythonHypothesisResult,
  PythonInitStatus,
} from "../../types/hypothesis";
import { formatPValue, formatStatNumber } from "../../utils/formatStats";
import { DistributionChart } from "../DistributionChart";

interface PythonOutputTabProps {
  result: PythonHypothesisResult | null;
  isStale: boolean;
  isExecuting: boolean;
  pythonStatus: PythonInitStatus;
  pythonStatusLabel: string;
  canExecutePython: boolean;
  onRunTest: () => void;
}

export function PythonOutputTab({
  result,
  isStale,
  isExecuting,
  pythonStatus,
  pythonStatusLabel,
  canExecutePython,
  onRunTest,
}: PythonOutputTabProps) {
  const [showRawJson, setShowRawJson] = useState(false);

  const runButtonDisabled = isExecuting || !canExecutePython;
  const runButtonLabel = isExecuting
    ? "Running Test…"
    : canExecutePython
      ? "Run Test"
      : pythonStatus === "unavailable"
        ? "Python Engine Unavailable"
        : `${pythonStatusLabel}…`;

  if (!result) {
    return (
      <div className="space-y-4">
        {/* Empty metric cards displaying em dash (—) before execution */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-md border border-teal-200/80 bg-teal-50/55 p-3.5">
            <div className="text-xs font-medium text-slate-600">Standard Error</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-400">
              —
            </div>
          </div>
          <div className="rounded-md border border-teal-200/80 bg-teal-50/55 p-3.5">
            <div className="text-xs font-medium text-slate-600">Test Statistic</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-400">
              —
            </div>
          </div>
          <div className="rounded-md border border-teal-200/80 bg-teal-50/55 p-3.5">
            <div className="text-xs font-medium text-slate-600">Degrees of Freedom</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-400">
              —
            </div>
          </div>
          <div className="rounded-md border border-teal-200/80 bg-teal-50/55 p-3.5">
            <div className="text-xs font-medium text-slate-600">Selected p-value</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-400">
              —
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-teal-200 bg-teal-50/35 px-6 py-10 text-center">
          <p className="text-[15px] font-semibold text-slate-800">
            Ready for analysis · No results yet
          </p>
          <p className="mt-1.5 max-w-md text-sm text-slate-600">
            Confirm running the test through the Conversational Assistant or click Run Test to compute verified Python + SciPy results.
          </p>
          <div className="mt-4 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={onRunTest}
              disabled={runButtonDisabled}
              title="Powered by Python + SciPy"
              className="inline-flex items-center gap-2 rounded-md bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {!canExecutePython && pythonStatus !== "unavailable" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {runButtonLabel}
            </button>
            <span className="text-[11px] font-medium text-slate-500">
              Powered by Python + SciPy
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (result.status === "error") {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <div className="font-semibold">Python Statistical Engine Error</div>
        <p className="mt-1 text-sm">{result.error}</p>
      </div>
    );
  }

  const stats = result.statistics!;
  const info = result.sample_info!;
  const hyp = result.hypotheses!;
  const outcomes = result.outcomes!;
  const engine = result.engine;

  return (
    <div className="space-y-4">
      {isStale && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[14px] text-amber-900">
          <span>
            Current inputs differ from this executed Python output. Run Test again to update calculations.
          </span>
          <button
            type="button"
            onClick={onRunTest}
            disabled={runButtonDisabled}
            className="rounded border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
          >
            {runButtonLabel}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
        <div>
          <h3 className="text-[16px] font-semibold text-slate-900">
            Python Statistical Summary
          </h3>
          <p className="text-xs text-slate-500">
            Deterministic output computed by hyp_test_tool3_agent_v2.py
          </p>
        </div>
        {engine && (
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-slate-500">
            {!isStale && (
              <>
                <span className="inline-flex items-center gap-1 font-sans font-semibold text-[#0F766E]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified by Python
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>Python {engine.python_version}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#0F766E] font-medium">
              {engine.scipy_available && engine.scipy_version
                ? `SciPy ${engine.scipy_version}`
                : engine.calculation_backend}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {engine.execution_mode === "fastapi_remote" ? "FastAPI" : "Local CLI"}
            </span>
          </div>
        )}
      </div>

      {engine && !engine.scipy_available && (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[14px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            SciPy is not active in this runtime environment. Retry setup in Engine Status or connect the FastAPI backend to execute with SciPy.
          </span>
        </div>
      )}

      {/* Key metrics strip with richer teal tint & prominent typography */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-md border border-teal-200 bg-teal-50/75 p-3.5 shadow-2xs">
          <div className="text-xs font-medium text-slate-600">Standard Error</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
            {isStale ? "—" : formatStatNumber(stats.standard_error)}
          </div>
        </div>
        <div className="rounded-md border border-blue-200 bg-blue-50/75 p-3.5 shadow-2xs">
          <div className="text-xs font-medium text-slate-600">{stats.statistic_label}</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#2563EB]">
            {isStale ? "—" : formatStatNumber(stats.test_statistic)}
          </div>
        </div>
        <div className="rounded-md border border-teal-200 bg-teal-50/75 p-3.5 shadow-2xs">
          <div className="text-xs font-medium text-slate-600">Degrees of Freedom</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900">
            {isStale
              ? "—"
              : stats.degrees_of_freedom !== null
                ? stats.degrees_of_freedom
                : "N/A"}
          </div>
        </div>
        <div className="rounded-md border border-teal-300 bg-teal-100/70 p-3.5 shadow-2xs">
          <div className="text-xs font-semibold text-[#0F766E]">Selected p-value</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0F766E]">
            {isStale ? "—" : formatPValue(stats.p_values.selected)}
          </div>
        </div>
      </div>

      {/* Prominent Python/SciPy sampling distribution chart directly below key metric cards */}
      {!isStale && result.chart_data && (
        <DistributionChart
          chartData={result.chart_data}
          direction={result.test_direction ?? "right-tailed"}
          statSymbol={stats.statistic_symbol}
          technicalOutcome={outcomes.technical_outcome}
        />
      )}

      {/* Structured summary table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-[14px]">
          <tbody className="divide-y divide-slate-200">
            <tr>
              <th className="w-48 bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Test Type
              </th>
              <td className="px-3.5 py-2.5 font-medium text-slate-900">
                {result.test_type} ({result.tail_label})
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Null Hypothesis
              </th>
              <td className="px-3.5 py-2.5 text-slate-900">
                <span className="font-mono font-semibold">{hyp.null_symbolic}</span>
                <span className="ml-2 text-slate-600">{hyp.null_text}</span>
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Alternative Hypothesis
              </th>
              <td className="px-3.5 py-2.5 text-slate-900">
                <span className="font-mono font-semibold text-[#0F766E]">
                  {hyp.alternative_symbolic}
                </span>
                <span className="ml-2 text-slate-600">{hyp.alternative_text}</span>
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Sample Information
              </th>
              <td className="px-3.5 py-2.5 font-mono text-[13px] tabular-nums text-slate-800">
                {info.variable_name} ({info.variable_description}) · n = {info.sample_size} · x̄ ={" "}
                {info.sample_mean} · μ₀ = {info.hypothesized_mean} · {info.sd_label} ={" "}
                {info.std_dev}
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Significance Level (α)
              </th>
              <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-900">
                {stats.alpha}
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                All P-Values
              </th>
              <td className="px-3.5 py-2.5 font-mono text-[13px] tabular-nums text-slate-800">
                Left-tailed: {formatPValue(stats.p_values.left_tailed)} · Right-tailed:{" "}
                {formatPValue(stats.p_values.right_tailed)} · Two-tailed:{" "}
                {formatPValue(stats.p_values.two_tailed)}
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Critical Values (α = 0.05)
              </th>
              <td className="px-3.5 py-2.5 font-mono text-[13px] tabular-nums text-slate-800">
                Left: {formatStatNumber(stats.critical_values.alpha_0_05.left)} · Right:{" "}
                {formatStatNumber(stats.critical_values.alpha_0_05.right)}
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Critical Values (α = 0.025)
              </th>
              <td className="px-3.5 py-2.5 font-mono text-[13px] tabular-nums text-slate-800">
                Left: {formatStatNumber(stats.critical_values.alpha_0_025.left)} · Right:{" "}
                {formatStatNumber(stats.critical_values.alpha_0_025.right)}
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Active Rejection Rule
              </th>
              <td className="px-3.5 py-2.5 font-mono text-[13px] tabular-nums font-medium text-[#B45309]">
                {stats.critical_values.active_rejection_rule}
              </td>
            </tr>
            <tr>
              <th className="bg-slate-50 px-3.5 py-2.5 font-medium text-slate-600">
                Decision Reference
              </th>
              <td
                className={`px-3.5 py-2.5 font-semibold ${
                  outcomes.reject_null ? "text-[#2563EB]" : "text-slate-800"
                }`}
              >
                {outcomes.technical_outcome}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Expandable raw JSON */}
      <div>
        <button
          type="button"
          onClick={() => setShowRawJson((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          {showRawJson ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
          View Raw Verified Python JSON
        </button>

        {showRawJson && (
          <pre className="mt-2 max-h-64 overflow-auto rounded-md border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
            {JSON.stringify(result, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
