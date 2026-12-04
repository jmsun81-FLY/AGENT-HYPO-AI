import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Info,
  Lightbulb,
  Loader2,
  Play,
  Sparkles,
} from "lucide-react";
import type {
  PythonHypothesisResult,
  PythonInitStatus,
} from "../types/hypothesis";
import {
  buildJsonExport,
  buildPlainTextReport,
  formatPValue,
  formatStatNumber,
} from "../utils/formatStats";
import { generatePdfReport } from "../utils/pdfReport";

interface ConclusionsPanelProps {
  result: PythonHypothesisResult | null;
  resultVersion: number;
  interpretation: string | null;
  geminiError: string | null;
  isExecuting: boolean;
  isInterpreting: boolean;
  isStale: boolean;
  pythonStatus: PythonInitStatus;
  pythonStatusLabel: string;
  canExecutePython: boolean;
  onRunTest: () => void;
  onRequestInterpretation: () => void;
}

function cleanMathTokens(text: string): string {
  return text
    .replace(/\\alpha/g, "α")
    .replace(/\\mu_0/g, "μ₀")
    .replace(/\\mu/g, "μ")
    .replace(/\\bar\{x\}/g, "x̄")
    .replace(/\\sigma/g, "σ")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\ne/g, "≠")
    .replace(/\$/g, "");
}

function renderInlineSegments(text: string) {
  const cleaned = cleanMathTokens(text);
  const parts = cleaned.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-[13px] text-slate-900"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderPlainProse(text: string) {
  return text.split("\n").map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={i} className="h-1.5" />;
    if (trimmed === "---") return <hr key={i} className="my-2 border-slate-200" />;
    if (/^#{1,4}\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#{1,4}\s+/, "");
      return (
        <h4 key={i} className="pt-1.5 text-[15px] font-semibold text-slate-900">
          {renderInlineSegments(heading)}
        </h4>
      );
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const item = trimmed.replace(/^[-*]\s+/, "");
      return (
        <div
          key={i}
          className="flex items-start gap-2 pl-1 text-[15px] leading-relaxed text-slate-700"
        >
          <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#4338CA]/60" />
          <span>{renderInlineSegments(item)}</span>
        </div>
      );
    }
    return (
      <p key={i} className="text-[15px] leading-relaxed text-slate-700">
        {renderInlineSegments(trimmed)}
      </p>
    );
  });
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ConclusionsPanel({
  result,
  resultVersion,
  interpretation,
  geminiError,
  isExecuting,
  isInterpreting,
  isStale,
  pythonStatus,
  pythonStatusLabel,
  canExecutePython,
  onRunTest,
  onRequestInterpretation,
}: ConclusionsPanelProps) {
  const [copied, setCopied] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (scrollAreaRef.current) {
        scrollAreaRef.current.scrollTop = 0;
      }
    });
    return () => cancelAnimationFrame(id);
  }, [resultVersion]);

  const hasVerifiedResults = result?.status === "success" && !isStale;
  const runButtonDisabled = isExecuting || !canExecutePython;
  const runButtonLabel = isExecuting
    ? "Running Test…"
    : canExecutePython
      ? "Run Test"
      : pythonStatus === "unavailable"
        ? "Python Engine Unavailable"
        : `${pythonStatusLabel}…`;

  const handleCopyReport = async () => {
    if (!result || result.status !== "success") return;
    const report = buildPlainTextReport(result, interpretation);
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = report;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const safeSlug =
    (result?.inputs?.variable_name || "hypothesis_test")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "hypothesis_test";

  const handleDownloadTxt = () => {
    if (!result || result.status !== "success") return;
    const report = buildPlainTextReport(result, interpretation);
    triggerFileDownload(
      report,
      `agent_hypo_${safeSlug}.txt`,
      "text/plain;charset=utf-8"
    );
  };

  const handleDownloadJson = () => {
    if (!result || result.status !== "success") return;
    const json = buildJsonExport(result, interpretation);
    triggerFileDownload(
      json,
      `agent_hypo_${safeSlug}.json`,
      "application/json;charset=utf-8"
    );
  };

  const handleDownloadPdf = () => {
    if (!hasVerifiedResults || !result) return;
    generatePdfReport(result, interpretation);
  };

  return (
    <section
      aria-label="Research Conclusions"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-indigo-200/90 bg-white shadow-sm"
    >
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-100/75 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#4338CA] text-white shadow-2xs"
            aria-hidden="true"
          >
            <Lightbulb className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-slate-900 leading-snug">
              Research Conclusions
            </h2>
            <p className="text-xs text-slate-600 truncate">
              Final decision · Practical outcome · Gemini interpretation
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!hasVerifiedResults}
            onClick={handleCopyReport}
            className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-[#4338CA] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            title="Copy verified Python results and Gemini interpretation"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#0F766E]" />
                <span className="text-[#0F766E]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                <span>Copy Results</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={!hasVerifiedResults}
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-[#4338CA] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            title="Download readable plain-text report"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>TXT</span>
          </button>
          <button
            type="button"
            disabled={!hasVerifiedResults}
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-[#4338CA] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            title="Download structured JSON export"
          >
            <FileCode2 className="h-3.5 w-3.5 text-slate-500" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            disabled={!hasVerifiedResults}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1 rounded border border-[#4338CA]/35 bg-[#4338CA] px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-800 disabled:bg-slate-200 disabled:border-slate-300 disabled:text-slate-400 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            title="Download formatted A4 PDF report with embedded chart"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      <div
        ref={scrollAreaRef}
        className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4"
      >
        {!result ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-indigo-200 bg-indigo-50/35 px-5 py-12 text-center">
            <p className="text-[15px] font-semibold text-slate-800">
              Ready for analysis · No results yet
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Run a hypothesis test through the Conversational Assistant or click Run Test in the Statistical Analysis panel to view the final decision, practical outcome, and Gemini interpretation.
            </p>
            <div className="mt-4 flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={onRunTest}
                disabled={runButtonDisabled}
                title="Powered by Python + SciPy"
                className="inline-flex items-center gap-2 rounded-md bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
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
        ) : result.status === "error" ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <div className="font-semibold">Python Statistical Engine Error</div>
            <p className="mt-1 text-sm">{result.error}</p>
          </div>
        ) : (
          <>
            {isStale && (
              <div className="flex items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[14px] text-amber-900">
                <span>
                  Inputs were modified after these conclusions were generated. Run Test again to refresh outcomes and exports.
                </span>
                <button
                  type="button"
                  onClick={onRunTest}
                  disabled={runButtonDisabled}
                  className="rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {runButtonLabel}
                </button>
              </div>
            )}

            {/* Section 1: Final Decision / Technical Outcome */}
            <section className="rounded-lg border border-blue-200/80 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-[16px] font-semibold text-slate-900">
                  Final Decision · Technical Outcome
                </h3>
                <span className="font-mono text-xs text-slate-500">
                  Deterministic Python Verdict
                </span>
              </div>

              <div
                className={`mt-3 flex items-center gap-2.5 rounded-md border px-3.5 py-3 text-[15px] font-semibold ${
                  result.outcomes!.reject_null
                    ? "border-blue-300 bg-blue-50 text-blue-950"
                    : "border-slate-300 bg-slate-100 text-slate-900"
                }`}
              >
                <Info
                  className={`h-4 w-4 shrink-0 ${
                    result.outcomes!.reject_null ? "text-[#2563EB]" : "text-slate-600"
                  }`}
                />
                <span>{result.outcomes!.technical_outcome}</span>
              </div>

              <div className="mt-2.5 font-mono text-xs tabular-nums text-slate-600">
                {result.test_type} · {result.statistics!.statistic_symbol} ={" "}
                {formatStatNumber(result.statistics!.test_statistic)} · p ={" "}
                {formatPValue(result.statistics!.p_values.selected)} · α ={" "}
                {result.statistics!.alpha}
              </div>
            </section>

            {/* Section 2: Practical Outcome */}
            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-[16px] font-semibold text-slate-900">
                  Practical Outcome
                </h3>
                <span className="text-xs font-medium text-[#0F766E]">
                  Python Research Summary
                </span>
              </div>

              <div className="mt-3 rounded-md border border-slate-200/80 bg-slate-50/85 p-3.5">
                <p className="text-[15px] leading-relaxed text-slate-800">
                  {result.outcomes!.practical_outcome}
                </p>
              </div>
            </section>

            {/* Section 3: Gemini Interpretation */}
            <section className="rounded-lg border border-indigo-200 bg-indigo-50/20 overflow-hidden shadow-2xs">
              <div className="flex items-center justify-between border-b border-indigo-200/80 bg-indigo-50/80 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#4338CA]" />
                  <h3 className="text-[16px] font-semibold text-slate-900">
                    Gemini Interpretation
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[#4338CA]">
                  AI Research Synthesis
                </span>
              </div>

              <div className="p-4 space-y-2">
                {isInterpreting ? (
                  <div className="rounded-md border border-indigo-200 bg-white p-3 text-xs font-mono text-indigo-900">
                    Handoff 2 in progress: Gemini is interpreting the verified Python results…
                  </div>
                ) : interpretation ? (
                  <div className="space-y-1.5">{renderPlainProse(interpretation)}</div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-indigo-200 bg-white p-3.5 text-[14px] text-slate-700">
                    <span>
                      {geminiError
                        ? geminiError
                        : "Python results are verified. Generate a plain-language Gemini interpretation when ready."}
                    </span>
                    <button
                      type="button"
                      onClick={onRequestInterpretation}
                      className="rounded-md bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
                    >
                      {geminiError
                        ? "Retry Gemini Interpretation"
                        : "Generate Gemini Interpretation"}
                    </button>
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </section>
  );
}
