import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { buildWhatsAppUrl } from '../config/env';
import type { ServiceModeId } from '../data/content';
import { requestLiveAdvisorTurn, type ChatTurn } from '../services/advisorApi';
import {
  ADVISOR_STEPS,
  MODE_TITLES,
  type AdvisorAnswers,
  type AdvisorRecommendation,
  applyStepAnswer,
  buildDeterministicRecommendation,
  buildStepAcknowledgment,
  createInitialAnswers,
} from '../services/advisorEngine';
import { Reveal } from './Reveal';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
}

interface NeedsAdvisorProps {
  preselectedMode?: ServiceModeId;
  preselectNonce: number;
}

function buildOpeningMessage(preselectedMode?: ServiceModeId): ChatMessage {
  if (preselectedMode) {
    const modeLabel = MODE_TITLES[preselectedMode];
    return {
      id: 'opening-preselected',
      role: 'assistant',
      text: `Anda memilih konteks awal ${modeLabel}. Mari kami bantu memastikan kecocokannya untuk kondisi sekolah Anda. Boleh sebutkan nama sekolah dan jenjang pendidikan Anda saat ini?`,
    };
  }
  return {
    id: 'opening-default',
    role: 'assistant',
    text: ADVISOR_STEPS[0].question,
  };
}

export function NeedsAdvisor({ preselectedMode, preselectNonce }: NeedsAdvisorProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildOpeningMessage(preselectedMode),
  ]);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<AdvisorAnswers>(() =>
    createInitialAnswers(preselectedMode)
  );
  const [inputValue, setInputValue] = useState<string>('');
  const [painSelections, setPainSelections] = useState<string[]>([]);
  const [validationError, setValidationError] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [dynamicChips, setDynamicChips] = useState<string[] | null>(null);
  const [recommendation, setRecommendation] = useState<AdvisorRecommendation | null>(null);
  const [engineMode, setEngineMode] = useState<'ready' | 'live' | 'local'>('ready');
  const [copied, setCopied] = useState<boolean>(false);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (preselectNonce === 0) return;
    setMessages([buildOpeningMessage(preselectedMode)]);
    setStepIndex(0);
    setAnswers(createInitialAnswers(preselectedMode));
    setInputValue('');
    setPainSelections([]);
    setValidationError('');
    setIsTyping(false);
    setDynamicChips(null);
    setRecommendation(null);
    setCopied(false);
    window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 350);
  }, [preselectedMode, preselectNonce]);

  useEffect(() => {
    const container = chatScrollRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages, isTyping, recommendation]);

  const currentStep = ADVISOR_STEPS[Math.min(stepIndex, ADVISOR_STEPS.length - 1)];
  const activeChips =
    recommendation !== null
      ? []
      : dynamicChips && dynamicChips.length > 0
        ? dynamicChips
        : currentStep.chips;

  const progressCompleted = recommendation
    ? ADVISOR_STEPS.length
    : Math.min(stepIndex, ADVISOR_STEPS.length);

  const resetAdvisor = () => {
    setMessages([buildOpeningMessage(preselectedMode)]);
    setStepIndex(0);
    setAnswers(createInitialAnswers(preselectedMode));
    setInputValue('');
    setPainSelections([]);
    setValidationError('');
    setIsTyping(false);
    setDynamicChips(null);
    setRecommendation(null);
    setCopied(false);
    inputRef.current?.focus();
  };

  const handleChipClick = (chip: string) => {
    if (isTyping || recommendation) return;

    // Step 4 accepts multiple challenges; toggling must not advance the chat.
    if (stepIndex === 4) {
      setPainSelections((prev) =>
        prev.includes(chip) ? prev.filter((item) => item !== chip) : [...prev, chip]
      );
      setValidationError('');
      inputRef.current?.focus();
      return;
    }

    // On Step 0, jenjang prefix chips populate the input so the user can type their school name smoothly
    if (stepIndex === 0 && chip.endsWith(' ')) {
      setInputValue(chip);
      setValidationError('');
      inputRef.current?.focus();
      return;
    }

    void submitAnswer(chip);
  };

  const submitAnswer = async (rawText: string) => {
    const customText = rawText.trim();
    const trimmed =
      stepIndex === 4
        ? [...painSelections, customText].filter((item) => item.length > 0).join('; ')
        : customText;

    if (!trimmed) {
      setValidationError(
        stepIndex === 4
          ? 'Pilih minimal satu tantangan atau tulis tantangan Anda sendiri.'
          : 'Silakan tulis jawaban singkat atau pilih salah satu opsi cepat.'
      );
      return;
    }

    if (stepIndex === 0 && (trimmed.length < 4 || /^\d+$/.test(trimmed))) {
      setValidationError(
        'Masukkan nama sekolah minimal 4 huruf, misalnya SMA Harapan Nusantara.'
      );
      return;
    }

    if (trimmed.length < 2) {
      setValidationError('Jawaban terlalu singkat. Mohon lengkapi sedikit agar analisis tepat.');
      return;
    }

    setValidationError('');
    setInputValue('');
    setPainSelections([]);

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    const nextAnswers = applyStepAnswer(answers, stepIndex, trimmed);
    const nextStep = stepIndex + 1;

    setMessages(nextMessages);
    setAnswers(nextAnswers);
    setIsTyping(true);
    setDynamicChips(null);

    const startedAt = Date.now();
    const historyPayload: ChatTurn[] = nextMessages.map((m) => ({
      role: m.role,
      content: m.text,
    }));

    const liveResult = await requestLiveAdvisorTurn({
      history: historyPayload,
      selectedModeLabel: preselectedMode ? MODE_TITLES[preselectedMode] : undefined,
      answers: nextAnswers,
    });

    // Ensure calm 350ms minimum skeleton perception so responses never jitter abruptly
    const elapsed = Date.now() - startedAt;
    if (elapsed < 350) {
      await new Promise((resolve) => window.setTimeout(resolve, 350 - elapsed));
    }

    if (liveResult) {
      setEngineMode('live');
      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: liveResult.text,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (liveResult.recommendation) {
        setRecommendation(liveResult.recommendation);
        setStepIndex(ADVISOR_STEPS.length);
      } else if (nextStep >= ADVISOR_STEPS.length) {
        // Synthesize guaranteed recommendation card after 6 turns even if model omitted structured JSON
        setRecommendation(buildDeterministicRecommendation(nextAnswers));
        setStepIndex(ADVISOR_STEPS.length);
      } else {
        setStepIndex(nextStep);
        if (liveResult.chips.length > 0) {
          setDynamicChips(liveResult.chips);
        }
      }
      setIsTyping(false);
      return;
    }

    // Seamless deterministic local fallback
    setEngineMode('local');
    if (nextStep >= ADVISOR_STEPS.length) {
      const rec = buildDeterministicRecommendation(nextAnswers);
      setMessages((prev) => [
        ...prev,
        {
          id: `local-final-${Date.now()}`,
          role: 'assistant',
          text: buildStepAcknowledgment(stepIndex, nextAnswers),
        },
      ]);
      setRecommendation(rec);
      setStepIndex(ADVISOR_STEPS.length);
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          role: 'assistant',
          text: buildStepAcknowledgment(stepIndex, nextAnswers),
        },
      ]);
      setStepIndex(nextStep);
    }
    setIsTyping(false);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTyping || recommendation) return;
    void submitAnswer(inputValue);
  };

  const handleCopySummary = async () => {
    if (!recommendation) return;
    try {
      await navigator.clipboard.writeText(recommendation.whatsappSummary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      setValidationError('Browser menolak akses salin otomatis. Silakan lanjut lewat WhatsApp.');
    }
  };

  return (
    <section
      id="advisor"
      aria-labelledby="advisor-heading"
      className="py-16 md:py-20 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="max-w-[680px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-[#475569]">
              <Sparkles className="h-3.5 w-3.5 text-[#0F172A]" strokeWidth={1.75} aria-hidden="true" />
              Asisten Kebutuhan Layanan AI
            </span>
            <h2
              id="advisor-heading"
              className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]"
            >
              Cek kecocokan dalam 60 detik
            </h2>
            <p className="mt-4 text-base text-[#475569] leading-relaxed">
              Jawab 6 pertanyaan singkat; dapatkan rekomendasi mode, jumlah kiosk, dan ringkasan WhatsApp.
            </p>
          </div>
        </Reveal>

        <Reveal delayMs={60}>
          <div className="mt-8 md:mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Sidebar: Live Progress & Profile Summary */}
            <aside className="lg:col-span-4 rounded-3xl bg-white border border-slate-200 p-6 bento-shadow flex flex-col gap-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/brand/tatap-icon-dark.svg"
                    alt="Asisten TATAP"
                    width={40}
                    height={40}
                    className="h-10 w-10 shrink-0"
                  />
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">Konsultan AI TATAP</p>
                    <p className="text-xs text-[#52606F] tabular-nums">
                      Langkah {progressCompleted} dari {ADVISOR_STEPS.length}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                    engineMode === 'live'
                      ? 'bg-[#DCFCE7] text-[#166534]'
                      : 'bg-[#F4F5F7] text-[#475569]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      engineMode === 'live' ? 'bg-[#16A34A]' : 'bg-[#0F172A]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {engineMode === 'live'
                      ? 'AI aktif'
                      : engineMode === 'local'
                        ? 'Panduan cepat'
                        : 'Siap membantu'}
                  </span>
                </span>
              </div>

              {preselectedMode && (
                <div className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4">
                  <p className="text-xs font-semibold text-[#52606F]">Pilihan awal dari kartu</p>
                  <p className="mt-1 text-sm font-bold text-[#0F172A]">
                    {MODE_TITLES[preselectedMode]}
                  </p>
                </div>
              )}

              {/* Step Checklist */}
              <ol className="flex flex-col gap-2">
                {ADVISOR_STEPS.map((step, idx) => {
                  const done = idx < progressCompleted;
                  const active = !recommendation && idx === stepIndex;
                  return (
                    <li
                      key={step.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        active
                          ? 'bg-[#0F172A] border-[#0F172A] text-white'
                          : done
                            ? 'bg-[#DCFCE7] border-slate-200 text-[#166534]'
                            : 'bg-[#F4F5F7] border-slate-200 text-[#52606F]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">0{idx + 1}</span>
                        <span>{step.label}</span>
                      </span>
                      {done && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />}
                    </li>
                  );
                })}
              </ol>

              {/* Captured snapshot or composed getting-started state */}
              <div className="rounded-2xl bg-[#F4F5F7] border border-slate-200 p-4">
                <p className="text-xs font-semibold text-[#52606F]">Catatan profil sekolah</p>
                {answers.schoolName ? (
                  <dl className="mt-3 flex flex-col gap-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#52606F]">Sekolah</dt>
                      <dd className="font-semibold text-[#0F172A] text-right">
                        {answers.schoolName}
                      </dd>
                    </div>
                    {answers.studentScale && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#52606F]">Skala</dt>
                        <dd className="font-semibold text-[#0F172A] text-right tabular-nums">
                          {answers.studentScale}
                        </dd>
                      </div>
                    )}
                    {answers.gateCount && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#52606F]">Gerbang</dt>
                        <dd className="font-semibold text-[#0F172A] text-right tabular-nums">
                          {answers.gateCount}
                        </dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="mt-2 text-xs text-[#475569] leading-relaxed">
                    Mulai dengan menyebut nama sekolah di panel percakapan sebelah kanan. Tidak perlu mengisi formulir panjang maupun membuat akun.
                  </p>
                )}
              </div>
            </aside>

            {/* Right Main Chat Workspace */}
            <div className="lg:col-span-8 rounded-3xl bg-white border border-slate-200 bento-shadow overflow-hidden flex flex-col">
              {/* Workspace Top Header */}
              <div className="flex items-center justify-between gap-3 px-6 py-4 bg-[#F8FAFC]">
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">
                    Ruang konsultasi layanan TATAP
                  </p>
                  <p className="text-xs text-[#52606F]">
                    Tanpa biaya konsultasi · Ringkasan otomatis tersambung ke WhatsApp
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetAdvisor}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-slate-100 active:scale-[0.98] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Ulangi konsultasi</span>
                </button>
              </div>
              <div className="h-px bg-slate-200" aria-hidden="true" />

              {/* Messages Stream */}
              <div
                ref={chatScrollRef}
                role="log"
                aria-live="polite"
                aria-label="Riwayat percakapan asisten kebutuhan TATAP"
                className="p-6 flex flex-col gap-4 max-h-[540px] overflow-y-auto bg-[#F4F5F7]"
              >
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[80%] rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#0F172A] border-[#0F172A] text-white'
                          : 'bg-white border-slate-200 text-[#0F172A] bento-shadow'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))}

                {/* Calm Skeleton Loader shaped like a chat bubble */}
                {isTyping && (
                  <div className="flex justify-start" aria-label="Asisten sedang menyusun jawaban">
                    <div className="w-64 sm:w-80 rounded-2xl bg-white border border-slate-200 p-4 flex flex-col gap-2">
                      <div className="animate-skeleton h-3 w-3/4 rounded-full bg-slate-200" />
                      <div className="animate-skeleton h-3 w-full rounded-full bg-slate-200" />
                      <div className="animate-skeleton h-3 w-1/2 rounded-full bg-slate-200" />
                    </div>
                  </div>
                )}

                {/* Recommendation Card */}
                {recommendation && (
                  <article className="mt-2 rounded-3xl bg-[#0F172A] text-white border border-slate-800 p-6 bento-shadow flex flex-col gap-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <span className="inline-flex items-center gap-2 rounded-full bg-[#BEF264] px-3 py-1 text-xs font-bold text-[#0F172A]">
                          Kartu Rekomendasi Layanan TATAP
                        </span>
                        <h3 className="mt-3 text-2xl font-bold tracking-tight text-white">
                          {recommendation.modeTitle} untuk {recommendation.schoolName}
                        </h3>
                        <p className="mt-1 text-sm text-slate-300">
                          Pratinjau alamat portal: <strong className="text-[#BEF264] font-semibold">{recommendation.domainPreview}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                        <p className="text-xs font-semibold text-slate-400">Estimasi Kiosk</p>
                        <p className="mt-1 text-sm font-bold text-white">
                          {recommendation.kioskEstimate}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                        <p className="text-xs font-semibold text-slate-400">Kesiapan jaringan</p>
                        <p className="mt-1 text-sm font-bold text-white">
                          {recommendation.offlineNote}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                        <p className="text-xs font-semibold text-slate-400">Estimasi aktivasi</p>
                        <p className="mt-1 text-sm font-bold text-white">
                          {recommendation.activationEstimate}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                      <p className="text-xs font-semibold text-[#BEF264]">
                        Alasan teknis rekomendasi
                      </p>
                      <ul className="mt-3 flex flex-col gap-2" role="list">
                        {recommendation.reasons.map((reason) => (
                          <li
                            key={reason}
                            className="flex items-start gap-2 text-sm text-slate-200 leading-relaxed"
                          >
                            <CheckCircle2
                              className="h-4 w-4 mt-1 text-[#BEF264] shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <a
                        href={buildWhatsAppUrl(recommendation.whatsappSummary)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#BEF264] px-6 py-3 text-base font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#D9F99D] active:scale-[0.98]"
                      >
                        <MessageCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Lanjut konsultasi dan demo di WhatsApp</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleCopySummary}
                        className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-slate-800 active:scale-[0.98] cursor-pointer"
                      >
                        {copied ? (
                          <>
                            <Check className="h-4 w-4 text-[#BEF264]" strokeWidth={1.75} aria-hidden="true" />
                            <span>Ringkasan tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            <span>Salin ringkasan kebutuhan</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                )}
              </div>

              {/* Quick-reply Chips + Free-Text Composer */}
              <div className="h-px bg-slate-200" aria-hidden="true" />
              {!recommendation ? (
                <div className="p-6 bg-white flex flex-col gap-4">
                  {activeChips.length > 0 && (
                    <div
                      className="flex flex-wrap gap-2"
                      role="group"
                      aria-label={
                        stepIndex === 4
                          ? 'Pilih satu atau lebih tantangan utama'
                          : 'Pilihan jawaban cepat'
                      }
                    >
                      {activeChips.map((chip) => {
                        const isSelected = stepIndex === 4 && painSelections.includes(chip);
                        return (
                          <button
                            key={chip}
                            type="button"
                            disabled={isTyping}
                            aria-pressed={stepIndex === 4 ? isSelected : undefined}
                            onClick={() => handleChipClick(chip)}
                            className={`rounded-full border px-3 py-2 text-xs sm:text-sm font-semibold transition-[transform,background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-50 cursor-pointer ${
                              isSelected
                                ? 'border-[#0F172A] bg-[#BEF264] text-[#0F172A]'
                                : 'border-slate-200 bg-[#F4F5F7] text-[#0F172A] hover:bg-[#BEF264] hover:border-[#BEF264]'
                            }`}
                          >
                            {isSelected && (
                              <Check className="mr-1 inline h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                            )}
                            {chip.trim()}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <form onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <label htmlFor="advisor-input" className="sr-only">
                        Jawaban kebutuhan sekolah Anda
                      </label>
                      <input
                        ref={inputRef}
                        id="advisor-input"
                        type="text"
                        value={inputValue}
                        disabled={isTyping}
                        onChange={(e) => {
                          setInputValue(e.target.value);
                          if (validationError) setValidationError('');
                        }}
                        placeholder={currentStep.placeholder}
                        aria-invalid={Boolean(validationError)}
                        aria-describedby={validationError ? 'advisor-error' : 'advisor-hint'}
                        className="flex-1 rounded-full border border-slate-200 bg-[#F4F5F7] px-4 py-3 text-sm text-[#0F172A] placeholder:text-[#52606F] transition-colors duration-300 focus:bg-white focus:border-[#0F172A]"
                      />
                      <button
                        type="submit"
                        disabled={isTyping}
                        aria-label={stepIndex === 4 ? 'Lanjut ke jalur pengadaan' : 'Kirim jawaban'}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0F172A] px-4 py-3 text-sm font-semibold text-white transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        <span className="hidden sm:inline">{stepIndex === 4 ? 'Lanjut' : 'Kirim'}</span>
                      </button>
                    </div>

                    {validationError ? (
                      <p
                        id="advisor-error"
                        role="alert"
                        className="text-xs font-semibold text-[#991B1B] px-2"
                      >
                        {validationError}
                      </p>
                    ) : (
                      <p id="advisor-hint" className="text-xs text-[#52606F] px-2">
                        {stepIndex === 4
                          ? 'Bisa pilih lebih dari satu, lalu tekan Lanjut.'
                          : currentStep.hint}
                      </p>
                    )}
                  </form>
                </div>
              ) : (
                <div className="px-6 py-4 bg-white flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#475569]">
                    Ingin membandingkan skenario jumlah gerbang atau unit yayasan lain?
                  </p>
                  <button
                    type="button"
                    onClick={resetAdvisor}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-[#F4F5F7] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-[transform,background-color] duration-300 hover:bg-slate-200 active:scale-[0.98] cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Mulai simulasi baru</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
