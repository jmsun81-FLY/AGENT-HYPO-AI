import { useEffect, useRef } from "react";
import { LineChart } from "lucide-react";
import type {
  HypothesisTestInputs,
  PythonHypothesisResult,
  PythonInitStatus,
  WorkspaceTab,
} from "../types/hypothesis";
import { InputsTab } from "./tabs/InputsTab";
import { HypothesesTab } from "./tabs/HypothesesTab";
import { PythonOutputTab } from "./tabs/PythonOutputTab";

interface WorkspacePanelProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  inputs: HypothesisTestInputs;
  result: PythonHypothesisResult | null;
  resultVersion: number;
  isExecuting: boolean;
  isStale: boolean;
  validationError: string | null;
  pythonStatus: PythonInitStatus;
  pythonStatusLabel: string;
  canExecutePython: boolean;
  onChangeInputs: (next: HypothesisTestInputs) => void;
  onRunTest: () => void;
  onLoadSample: () => void;
  onClearCustom: () => void;
}

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "inputs", label: "Inputs" },
  { id: "hypotheses", label: "Hypotheses" },
  { id: "python", label: "Python Output" },
];

export function WorkspacePanel({
  activeTab,
  onSelectTab,
  inputs,
  result,
  resultVersion,
  isExecuting,
  isStale,
  validationError,
  pythonStatus,
  pythonStatusLabel,
  canExecutePython,
  onChangeInputs,
  onRunTest,
  onLoadSample,
  onClearCustom,
}: WorkspacePanelProps) {
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (scrollAreaRef.current) {
        scrollAreaRef.current.scrollTop = 0;
      }
    });
    return () => cancelAnimationFrame(id);
  }, [resultVersion, activeTab]);

  const isVerified = result?.status === "success" && !isStale;

  return (
    <section
      aria-label="Statistical Analysis Workspace"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-teal-200/90 bg-white shadow-sm"
    >
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 bg-teal-100/75 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0F766E] text-white shadow-2xs"
            aria-hidden="true"
          >
            <LineChart className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-slate-900 leading-snug">
              Statistical Analysis
            </h2>
            <p className="text-xs text-slate-600 truncate">
              {isVerified
                ? `${result.test_type} · ${result.tail_label}`
                : "Parameters, hypotheses & SciPy results"}
            </p>
          </div>
        </div>

        <nav
          className="flex items-center gap-1 rounded-md border border-teal-200 bg-white/90 p-1"
          role="tablist"
          aria-label="Statistical analysis sections"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTab(tab.id)}
                className={`rounded px-3 py-1.5 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-[#0F766E] text-white shadow-xs"
                    : "text-slate-700 hover:bg-teal-50 hover:text-[#0F766E]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div ref={scrollAreaRef} className="flex-1 min-h-0 overflow-y-auto p-4">
        {activeTab === "inputs" && (
          <InputsTab
            inputs={inputs}
            isExecuting={isExecuting}
            isVerified={isVerified}
            validationError={validationError}
            pythonStatus={pythonStatus}
            pythonStatusLabel={pythonStatusLabel}
            canExecutePython={canExecutePython}
            onChange={onChangeInputs}
            onRunTest={onRunTest}
            onLoadSample={onLoadSample}
            onClearCustom={onClearCustom}
          />
        )}

        {activeTab === "hypotheses" && (
          <HypothesesTab
            key={`hyp-${resultVersion}`}
            inputs={inputs}
            result={result}
            isStale={isStale}
          />
        )}

        {activeTab === "python" && (
          <PythonOutputTab
            key={`py-${resultVersion}`}
            result={result}
            isStale={isStale}
            isExecuting={isExecuting}
            pythonStatus={pythonStatus}
            pythonStatusLabel={pythonStatusLabel}
            canExecutePython={canExecutePython}
            onRunTest={onRunTest}
          />
        )}
      </div>
    </section>
  );
}
