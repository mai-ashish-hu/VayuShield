import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import { LANG_META, type TelemetryPayload } from "@vayushield/shared";
import {
  askVayuShieldChat,
  type ChatResponseData,
  type ClientProfileState,
  type PlanResponseData,
} from "../lib/api";
import { UI_COPY } from "../lib/aqi-theme";
import type { WhatIfSimState } from "@vayushield/shared";

interface FamilyRoutineTabProps {
  profile: ClientProfileState;
  telemetry: TelemetryPayload | null;
  planData: PlanResponseData | null;
  isGenerating: boolean;
  error: string | null;
  activeActionCodes: string[];
  simState: WhatIfSimState;
  onRegenerate: () => void;
}

interface ChatTurn {
  id: string;
  question: string;
  response?: ChatResponseData;
  error?: string;
}

const QUICK_PROMPTS = [
  "Can my child play outdoors at 4 PM today?",
  "How do I build a ₹1,500 DIY box-fan filter?",
  "Safest tadka and kitchen ventilation steps today?",
  "What N95 mask routine works best for my commute?",
];

export function FamilyRoutineTab({
  profile,
  telemetry,
  planData,
  isGenerating,
  error,
  activeActionCodes,
  simState,
  onRegenerate,
}: FamilyRoutineTabProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [question, setQuestion] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);

  const copy = UI_COPY[profile.preferred_lang];

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function handleToggleSpeech() {
    if (!("speechSynthesis" in window) || !planData) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const { plan } = planData;
    const summaryText = [
      plan.headline_brief,
      ...plan.diurnal_schedule.map(
        (slot) => `${slot.time_window}. ${slot.do_this}. Avoid: ${slot.avoid_this}.`
      ),
    ].join(" ");

    const utterance = new SpeechSynthesisUtterance(summaryText);
    utterance.lang = LANG_META[profile.preferred_lang].speechLocale;
    utterance.rate = 0.96;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3 || isAsking) return;

    const turnId = crypto.randomUUID();
    setChatHistory((prev) => [...prev, { id: turnId, question: trimmed }]);
    setQuestion("");
    setIsAsking(true);

    try {
      const res = await askVayuShieldChat({
        question: trimmed,
        profile,
        activeActionCodes,
        simState,
      });
      setChatHistory((prev) =>
        prev.map((t) => (t.id === turnId ? { ...t, response: res } : t))
      );
    } catch (err) {
      setChatHistory((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? { ...t, error: err instanceof Error ? err.message : "Could not answer question" }
            : t
        )
      );
    } finally {
      setIsAsking(false);
    }
  }

  if (isGenerating && !planData) {
    return (
      <section aria-busy="true" className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl border border-line bg-surface" />
        <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />
      </section>
    );
  }

  if (error && !planData) {
    return (
      <section className="rounded-2xl border border-red-300 bg-surface p-6 dark:border-red-900">
        <h2 className="text-lg font-bold text-ink">Unable to build daily routine</h2>
        <p className="mt-1 text-sm text-ink-muted">{error}</p>
        <button
          type="button"
          onClick={onRegenerate}
          className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry Routine Generation
        </button>
      </section>
    );
  }

  if (!planData) return null;

  const { plan, modelUsed, source } = planData;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 8 Cols: Executive Brief, Member Risks & 5-Block Schedule */}
      <div className="space-y-5 lg:col-span-8">
        {/* Executive Brief & Action Controls */}
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-ink sm:text-xl">
                Today&apos;s Family Action Plan — {profile.city_name}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-2.5 py-1 text-xs font-medium text-ink-muted">
                <Cpu className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                {source === "deterministic_fallback"
                  ? "Deterministic Physics Engine"
                  : `${modelUsed} (${source})`}
              </span>

              {"speechSynthesis" in window && (
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-surface-subtle"
                >
                  {isSpeaking ? (
                    <VolumeX className="h-4 w-4 text-red-600" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-accent" aria-hidden="true" />
                  )}
                  {isSpeaking ? copy.stopBrief : copy.listenBrief}
                </button>
              )}

              <button
                type="button"
                onClick={onRegenerate}
                disabled={isGenerating}
                className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-60"
              >
                {isGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                Regenerate Plan
              </button>
            </div>
          </div>

          <p className="mt-3 text-base leading-relaxed text-ink">{plan.headline_brief}</p>

          {/* Member Vulnerability Cards */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {plan.risk_summary_by_member.map((member) => {
              const badgeStyle =
                member.risk_level === "Critical"
                  ? "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200"
                  : member.risk_level === "High"
                    ? "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200"
                    : member.risk_level === "Moderate"
                      ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                      : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200";
              return (
                <div
                  key={member.member_type}
                  className="rounded-xl border border-line bg-canvas p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink">{member.member_type}</span>
                    <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${badgeStyle}`}>
                      {member.risk_level}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                    {member.key_precaution}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5-Block Diurnal Schedule */}
        <section className="space-y-3" aria-label="5-Block Diurnal Routine">
          <h3 className="text-base font-bold text-ink">5-Block Low-Emission Daily Schedule</h3>
          <div className="space-y-3">
            {plan.diurnal_schedule.map((block) => {
              const isClean = /clean|dispersion|midday/i.test(block.time_window + block.air_status);
              return (
                <article
                  key={block.time_window}
                  className="rounded-2xl border border-line bg-surface p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-base font-bold text-ink">{block.time_window}</h4>
                      <span className="text-xs text-ink-muted">Focus: {block.target_member}</span>
                    </div>
                    <span
                      className={`inline-flex max-w-full items-center rounded-lg px-2.5 py-1 text-xs font-bold ${
                        isClean
                          ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                          : "bg-surface-subtle text-ink"
                      }`}
                    >
                      {block.air_status}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-start gap-2">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink">Recommended Action</div>
                        <p className="mt-0.5 text-sm text-ink-muted">{block.do_this}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink">Avoid</div>
                        <p className="mt-0.5 text-sm text-ink-muted">{block.avoid_this}</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-canvas p-3 text-xs sm:grid-cols-2 sm:items-center sm:gap-4">
                    <div className="min-w-0">
                      <span className="font-bold text-accent">Low-Emission Swap: </span>
                      <span className="text-ink">{block.low_emission_swap}</span>
                    </div>
                    <div className="min-w-0 text-ink-muted sm:text-right">{block.impact_why}</div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right 4 Cols: Contextual "Ask VayuShield" Grounded Q&A Drawer */}
      <aside className="lg:col-span-4">
        <div className="sticky top-6 flex flex-col rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2 border-b border-line pb-3">
            <MessageSquare className="h-5 w-5 text-accent" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-ink">Ask VayuShield</h3>
              <p className="text-xs text-ink-muted">
                Grounded in live {profile.city_name} telemetry ({telemetry?.current.cpcb.displayNaqi ?? "—"} NAQI)
              </p>
            </div>
          </div>

          {/* Quick-Ask Suggestions */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => void submitQuestion(qp)}
                disabled={isAsking}
                className="cursor-pointer rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-subtle disabled:opacity-50"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Conversation Thread */}
          <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1" aria-live="polite">
            {chatHistory.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line bg-canvas p-4 text-xs leading-relaxed text-ink-muted">
                Ask anything about safe outdoor timing, DIY filtration, school commutes, or kitchen exhaust for your household.
              </p>
            ) : (
              chatHistory.map((turn) => (
                <div key={turn.id} className="space-y-2 rounded-xl border border-line bg-canvas p-3.5">
                  <div className="text-xs font-bold text-ink">Q: {turn.question}</div>
                  {turn.error ? (
                    <div className="flex items-start gap-1.5 text-xs text-red-700 dark:text-red-300">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{turn.error}</span>
                    </div>
                  ) : turn.response ? (
                    <div className="space-y-2 text-xs">
                      <p className="leading-relaxed text-ink">{turn.response.reply.answer}</p>
                      <ul className="list-disc space-y-1 pl-4 text-ink-muted">
                        {turn.response.reply.action_steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {turn.response.reply.grounded_numbers_used.map((num) => (
                          <span
                            key={num}
                            className="tabular-data rounded bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-muted"
                          >
                            {num}
                          </span>
                        ))}
                      </div>
                      {turn.response.reply.medical_notice && (
                        <p className="text-[11px] text-ink-muted italic">
                          {turn.response.reply.medical_notice}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Checking telemetry &amp; generating answer...
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuestion(question);
            }}
            className="mt-4 flex items-center gap-2 border-t border-line pt-3"
          >
            <input
              type="text"
              aria-label="Ask VayuShield a question"
              placeholder="Ask about timing, masks, DIY filters..."
              maxLength={500}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="h-11 w-full min-w-0 flex-1 rounded-xl border border-line bg-canvas px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={isAsking || question.trim().length < 3}
              aria-label="Send question"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-accent text-accent-ink hover:opacity-95 disabled:opacity-50"
            >
              {isAsking ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
