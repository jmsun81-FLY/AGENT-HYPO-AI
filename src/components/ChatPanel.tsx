import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Loader2,
  MessageSquare,
  Send,
} from "lucide-react";
import type { ChatMessage, PythonInitStatus } from "../types/hypothesis";

interface ChatPanelProps {
  messages: ChatMessage[];
  isSending: boolean;
  pythonStatus: PythonInitStatus;
  pythonStatusLabel: string;
  canExecutePython: boolean;
  onSendMessage: (text: string) => void;
}

const QUICK_PROMPTS = [
  "Yes, run the sample test",
  "Switch to a two-tailed test",
  "Switch to a left-tailed test",
  "Use a Z-test with known σ = 1.579",
];

const INITIAL_TEXTAREA_HEIGHT = 128;
const MAX_TEXTAREA_HEIGHT = 240;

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
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[13px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderFormattedText(content: string) {
  const lines = content.split("\n");
  return lines.map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={i} className="h-1.5" />;
    }
    if (trimmed === "---") {
      return <hr key={i} className="my-2 border-slate-200" />;
    }
    if (/^#{1,4}\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#{1,4}\s+/, "");
      return (
        <h4 key={i} className="pt-1 text-sm font-semibold tracking-wide text-slate-900">
          {renderInlineSegments(heading)}
        </h4>
      );
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const item = trimmed.replace(/^[-*]\s+/, "");
      return (
        <div key={i} className="flex items-start gap-2 pl-1 leading-relaxed">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
          <span>{renderInlineSegments(item)}</span>
        </div>
      );
    }
    return (
      <p key={i} className="leading-relaxed">
        {renderInlineSegments(trimmed)}
      </p>
    );
  });
}

export function ChatPanel({
  messages,
  isSending,
  pythonStatus,
  pythonStatusLabel,
  canExecutePython,
  onSendMessage,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
    return () => cancelAnimationFrame(id);
  }, [messages, isSending]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (draft.length === 0) {
      el.style.height = `${INITIAL_TEXTAREA_HEIGHT}px`;
      return;
    }
    el.style.height = `${INITIAL_TEXTAREA_HEIGHT}px`;
    const nextHeight = Math.min(
      MAX_TEXTAREA_HEIGHT,
      Math.max(INITIAL_TEXTAREA_HEIGHT, el.scrollHeight)
    );
    el.style.height = `${nextHeight}px`;
  }, [draft]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setDraft("");
    onSendMessage(trimmed);
  };

  return (
    <section
      aria-label="Gemini Hypothesis Testing Chat"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-blue-200/90 bg-white shadow-sm"
    >
      <div className="shrink-0 flex items-center justify-between border-b border-blue-200 bg-blue-100/80 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#2563EB] text-white shadow-2xs"
            aria-hidden="true"
          >
            <MessageSquare className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-slate-900 leading-snug">
              Conversational Assistant
            </h2>
            <p className="text-xs text-slate-600 truncate">
              Natural-language intake · Structured handoff to Python
            </p>
          </div>
        </div>
        <span className="font-mono text-xs font-semibold text-[#2563EB] shrink-0">
          α = 0.05
        </span>
      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 space-y-4 overflow-y-auto px-4 py-3.5">
        {messages.map((msg) => {
          const isAssistant = msg.role === "assistant";
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isAssistant ? "items-start" : "items-end"}`}
            >
              <div className="mb-1 flex items-center gap-2 text-xs text-slate-500">
                <span className="font-medium text-slate-700">
                  {isAssistant ? "AGENT HYPO" : "Researcher"}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{msg.timestamp}</span>
              </div>

              <div
                className={`max-w-[94%] rounded-lg px-4 py-3 text-[15px] leading-relaxed break-words ${
                  isAssistant
                    ? "border border-blue-200/80 bg-blue-50/55 text-slate-800"
                    : "bg-[#2563EB] text-white shadow-2xs"
                }`}
              >
                <div
                  className={
                    isAssistant
                      ? "space-y-1.5"
                      : "space-y-1.5 text-white [&_*]:text-white"
                  }
                >
                  {renderFormattedText(msg.content)}
                </div>

                {msg.handoffTrace && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-blue-100 pt-2 text-[11px] font-mono text-slate-600">
                    <ArrowRightLeft className="h-3 w-3 text-[#2563EB]" />
                    <span>Handoff: {msg.handoffTrace.toolName}</span>
                    {msg.handoffTrace.testType && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{msg.handoffTrace.testType}</span>
                      </>
                    )}
                    {msg.handoffTrace.direction && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{msg.handoffTrace.direction}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        msg.handoffTrace.status === "executed"
                          ? "text-[#0F766E] font-medium"
                          : "text-red-700 font-medium"
                      }
                    >
                      {msg.handoffTrace.status === "executed"
                        ? msg.handoffTrace.scipyAvailable
                          ? "Python + SciPy Verified"
                          : "Python Verified"
                        : "Python Error"}
                    </span>
                    {msg.handoffTrace.handoff2Succeeded === false && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#D97706] font-medium">
                          Gemini Interpretation Pending
                        </span>
                      </>
                    )}
                    {msg.handoffTrace.modelUsed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{msg.handoffTrace.modelUsed}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="flex flex-col items-start">
            <div className="mb-1 text-xs font-medium text-slate-600">AGENT HYPO</div>
            <div className="rounded-lg border border-blue-100 bg-[#F4F7FB] px-4 py-2.5 text-xs text-slate-600 font-mono">
              Coordinating with Gemini and Python statistical engine…
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-200 bg-slate-50/80 px-4 py-3">
        {!canExecutePython && (
          <div
            className={`mb-2 flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-medium ${
              pythonStatus === "unavailable"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-sky-200 bg-sky-50 text-sky-900"
            }`}
          >
            {pythonStatus === "unavailable" ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-700" />
            ) : (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#2563EB]" />
            )}
            <span>
              {pythonStatus === "unavailable"
                ? "Python Engine Unavailable · Statistical execution disabled until setup succeeds."
                : `${pythonStatusLabel}… Statistical execution will resume automatically once SciPy is ready.`}
            </span>
          </div>
        )}

        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isSending || !canExecutePython}
              onClick={() => onSendMessage(prompt)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 hover:text-[#2563EB] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            style={{ height: `${INITIAL_TEXTAREA_HEIGHT}px` }}
            placeholder="Describe your research question, provide sample parameters (n, x̄, μ₀, s or σ, tail direction), or ask a follow-up question…"
            className="w-full min-h-[128px] max-h-[240px] resize-y overflow-y-auto rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              Enter to send · Shift + Enter for new line
            </span>
            <button
              type="submit"
              disabled={isSending || !draft.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
