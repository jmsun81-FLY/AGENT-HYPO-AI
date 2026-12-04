import { DistributionChart } from "../DistributionChart";
import type { HypothesisTestInputs, PythonHypothesisResult } from "../../types/hypothesis";

interface HypothesesTabProps {
  inputs: HypothesisTestInputs;
  result: PythonHypothesisResult | null;
  isStale: boolean;
}

export function HypothesesTab({ inputs, result, isStale }: HypothesesTabProps) {
  const rawMu0 = String(inputs.hypothesized_mean).trim();
  const mu0Text =
    rawMu0 !== "" && Number.isFinite(Number(rawMu0))
      ? String(Number(rawMu0))
      : "μ₀";
  const varName = inputs.variable_name.trim() || "the variable";
  const varDesc = inputs.variable_description.trim() || varName;

  const hasVerifiedResult =
    result?.status === "success" && !isStale && Boolean(result.hypotheses);

  let h0Sym = `H₀: μ ≤ ${mu0Text}`;
  let haSym = `Hₐ: μ > ${mu0Text}`;
  let h0Desc = `The population mean of ${varName} (${varDesc}) is less than or equal to ${mu0Text}.`;
  let haDesc = `The population mean of ${varName} (${varDesc}) is greater than ${mu0Text}.`;

  if (hasVerifiedResult && result?.hypotheses) {
    h0Sym = result.hypotheses.null_symbolic;
    haSym = result.hypotheses.alternative_symbolic;
    h0Desc = result.hypotheses.null_text;
    haDesc = result.hypotheses.alternative_text;
  } else if (inputs.test_direction === "left-tailed") {
    h0Sym = `H₀: μ ≥ ${mu0Text}`;
    haSym = `Hₐ: μ < ${mu0Text}`;
    h0Desc = `The population mean of ${varName} (${varDesc}) is greater than or equal to ${mu0Text}.`;
    haDesc = `The population mean of ${varName} (${varDesc}) is less than ${mu0Text}.`;
  } else if (inputs.test_direction === "two-tailed") {
    h0Sym = `H₀: μ = ${mu0Text}`;
    haSym = `Hₐ: μ ≠ ${mu0Text}`;
    h0Desc = `The population mean of ${varName} (${varDesc}) is equal to ${mu0Text}.`;
    haDesc = `The population mean of ${varName} (${varDesc}) is not equal to ${mu0Text}.`;
  }

  const testType = inputs.pop_std_known ? "One-Sample Z-Test" : "One-Sample T-Test";
  const rawN = String(inputs.sample_size).trim();
  const nNum = rawN !== "" ? Number(rawN) : NaN;
  const dfDisplay = inputs.pop_std_known
    ? "N/A (Normal Z)"
    : Number.isFinite(nNum) && nNum >= 2
      ? String(Math.floor(nNum - 1))
      : "—";

  return (
    <div className="space-y-4">
      {isStale && result?.status === "success" && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[14px] text-amber-900">
          Inputs were modified after the last Python run. Re-run the test to update Python-verified hypotheses and statistics.
        </div>
      )}

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4">
          <div className="text-xs font-medium text-slate-500">Null Hypothesis</div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900">
            {h0Sym}
          </div>
          <p className="mt-2 text-[14.5px] leading-relaxed text-slate-700">{h0Desc}</p>
        </div>

        <div className="rounded-lg border border-teal-200 bg-teal-50/55 p-4">
          <div className="text-xs font-medium text-[#0F766E]">Alternative Hypothesis</div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#0F766E]">
            {haSym}
          </div>
          <p className="mt-2 text-[14.5px] leading-relaxed text-slate-700">{haDesc}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3.5 rounded-lg border border-teal-200/80 bg-teal-50/40 p-4 sm:grid-cols-4">
        <div>
          <div className="text-xs text-slate-500">Selected Test</div>
          <div className="mt-0.5 text-[15px] font-semibold text-slate-900">{testType}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Population SD</div>
          <div className="mt-0.5 text-[15px] font-medium text-slate-800">
            {inputs.pop_std_known ? "Known (σ)" : "Unknown (s)"}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Degrees of Freedom</div>
          <div className="mt-0.5 font-mono text-[15px] font-medium tabular-nums text-slate-900">
            {dfDisplay}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Significance Level</div>
          <div className="mt-0.5 font-mono text-[15px] font-medium tabular-nums text-[#0F766E]">
            α = 0.05
          </div>
        </div>
      </div>

      {hasVerifiedResult && result?.chart_data ? (
        <DistributionChart
          chartData={result.chart_data}
          direction={result.test_direction ?? inputs.test_direction}
          statSymbol={result.statistics?.statistic_symbol}
          technicalOutcome={result.outcomes?.technical_outcome}
        />
      ) : (
        <div className="rounded-lg border border-dashed border-teal-200 bg-teal-50/35 px-4 py-5 text-center">
          <div className="text-sm font-semibold text-slate-800">
            Ready for analysis
          </div>
          <p className="mt-1 text-xs text-slate-600">
            No results yet. Run the hypothesis test to generate the Python + SciPy sampling distribution visualization.
          </p>
        </div>
      )}
    </div>
  );
}
