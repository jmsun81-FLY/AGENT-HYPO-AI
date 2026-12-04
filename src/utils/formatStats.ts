import type { PythonHypothesisResult } from "../types/hypothesis";

/**
 * Format p-values consistently across Python Output, Conclusions, and Exports:
 * - Ordinary p-values (>= 1e-5) display to 6 decimal places.
 * - Extremely small positive p-values (< 1e-5) display in scientific notation
 *   instead of rounding to 0.000000.
 */
export function formatPValue(p: number | null | undefined): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return "N/A";
  if (p === 0) return "< 1.0000e-300";
  if (p > 0 && p < 1e-5) {
    return p.toExponential(4);
  }
  return p.toFixed(6);
}

/**
 * Format test statistics, standard errors, and critical values consistently.
 * Avoids "-0.000000" and uses scientific notation for ultra-tiny/huge magnitudes.
 */
export function formatStatNumber(
  value: number | null | undefined,
  decimals = 6
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "N/A";
  }
  const normalized = Object.is(value, -0) || Math.abs(value) === 0 ? 0 : value;
  const abs = Math.abs(normalized);
  if (abs > 0 && (abs < 1e-5 || abs >= 1e7)) {
    return normalized.toExponential(4);
  }
  return normalized.toFixed(decimals);
}

/**
 * Build a readable plain-text summary clearly separating verified Python results
 * from Gemini's plain-language interpretation.
 */
export function buildPlainTextReport(
  result: PythonHypothesisResult,
  interpretation: string | null
): string {
  if (result.status !== "success" || !result.statistics || !result.sample_info || !result.hypotheses || !result.outcomes) {
    return "No verified hypothesis test results available to export.";
  }

  const stats = result.statistics;
  const info = result.sample_info;
  const hyp = result.hypotheses;
  const outcomes = result.outcomes;

  const lines: string[] = [
    "AGENT HYPO — One-Sample Hypothesis Testing Report",
    `Generated: ${new Date().toISOString()}`,
    "",
    "============================================================",
    "1. PYTHON STATISTICAL RESULTS (Deterministic SciPy Engine)",
    "============================================================",
    `Test Type:             ${result.test_type} (${result.tail_label})`,
    `Variable:              ${info.variable_name} (${info.variable_description})`,
    `Sample Size (n):       ${info.sample_size}`,
    `Sample Mean (x̄):       ${info.sample_mean}`,
    `Hypothesized Mean μ₀:  ${info.hypothesized_mean}`,
    `${info.sd_label}: ${info.std_dev}`,
    `Significance Level α:  ${stats.alpha}`,
    `Null Hypothesis:       ${hyp.null_symbolic} — ${hyp.null_text}`,
    `Alternative Hyp.:      ${hyp.alternative_symbolic} — ${hyp.alternative_text}`,
    `Standard Error:        ${formatStatNumber(stats.standard_error)}`,
    `${stats.statistic_label}:       ${formatStatNumber(stats.test_statistic)}`,
    `Degrees of Freedom:    ${stats.degrees_of_freedom !== null ? stats.degrees_of_freedom : "N/A"}`,
    `Selected p-value:      ${formatPValue(stats.p_values.selected)}`,
    `All p-values:          Left=${formatPValue(stats.p_values.left_tailed)} | Right=${formatPValue(stats.p_values.right_tailed)} | Two-tailed=${formatPValue(stats.p_values.two_tailed)}`,
    `Active Rejection Rule: ${stats.critical_values.active_rejection_rule}`,
    "",
    "============================================================",
    "2. PYTHON TECHNICAL AND PRACTICAL OUTCOMES",
    "============================================================",
    `Technical Outcome:     ${outcomes.technical_outcome}`,
    `Practical Outcome:     ${outcomes.practical_outcome}`,
    "",
    "============================================================",
    "3. GEMINI INTERPRETATION (Anchored to Verified Python JSON)",
    "============================================================",
    interpretation ? interpretation.trim() : "Gemini interpretation has not been generated for this run.",
    "",
  ];

  return lines.join("\n");
}

/**
 * Build structured JSON export keeping full-precision Python values alongside
 * formatted p-value strings and clearly separated Gemini interpretation.
 */
export function buildJsonExport(
  result: PythonHypothesisResult,
  interpretation: string | null
): string {
  const stats = result.statistics;
  const exportPayload = {
    application: "AGENT HYPO",
    exported_at: new Date().toISOString(),
    python_statistical_results: {
      status: result.status,
      test_type: result.test_type,
      test_direction: result.test_direction,
      tail_label: result.tail_label,
      sample_info: result.sample_info,
      hypotheses: result.hypotheses,
      statistics: stats,
      formatted_p_values: stats
        ? {
            selected: formatPValue(stats.p_values.selected),
            left_tailed: formatPValue(stats.p_values.left_tailed),
            right_tailed: formatPValue(stats.p_values.right_tailed),
            two_tailed: formatPValue(stats.p_values.two_tailed),
          }
        : undefined,
      engine: result.engine,
    },
    python_outcomes: result.outcomes ?? null,
    gemini_interpretation: interpretation ?? null,
  };

  return JSON.stringify(exportPayload, null, 2);
}
