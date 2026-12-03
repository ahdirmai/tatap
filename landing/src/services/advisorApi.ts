import { AI_PROXY_URL } from '../config/env';
import type { ServiceModeId } from '../data/content';
import {
  type AdvisorAnswers,
  type AdvisorRecommendation,
  MODE_TITLES,
  buildDeterministicRecommendation,
  slugifySchoolSubdomain,
} from './advisorEngine';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ParsedAiResponse {
  text: string;
  chips: string[];
  recommendation: AdvisorRecommendation | null;
  provider: 'live' | 'local';
}

function sanitizeCopy(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

function parseRawModelOutput(
  rawContent: string,
  fallbackAnswers: AdvisorAnswers
): Omit<ParsedAiResponse, 'provider'> {
  let cleaned = sanitizeCopy(rawContent);
  let chips: string[] = [];
  let recommendation: AdvisorRecommendation | null = null;

  const chipsMatch = cleaned.match(/<chips>\s*(\[[\s\S]*?\])\s*<\/chips>/i);
  if (chipsMatch) {
    cleaned = cleaned.replace(chipsMatch[0], '').trim();
    try {
      const parsed = JSON.parse(chipsMatch[1]);
      if (Array.isArray(parsed)) {
        chips = parsed
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, 4);
      }
    } catch {
      chips = [];
    }
  }

  const recMatch = cleaned.match(/```(?:tatap_recommendation|json)\s*([\s\S]*?)```/i);
  if (recMatch) {
    cleaned = cleaned.replace(recMatch[0], '').trim();
    try {
      const obj = JSON.parse(recMatch[1]) as Partial<{
        recommendedMode: string;
        schoolName: string;
        schoolLevel: string;
        subdomainPreview: string;
        studentScale: string;
        gateCount: string;
        kioskEstimate: string;
        offlineNote: string;
        activationEstimate: string;
        primaryPain: string;
        procurementPath: string;
        reasons: string[];
        whatsappSummary: string;
      }>;

      const base = buildDeterministicRecommendation(fallbackAnswers);
      const validMode: ServiceModeId =
        obj.recommendedMode === 'saas' ||
        obj.recommendedMode === 'whitelabel' ||
        obj.recommendedMode === 'onpremise'
          ? obj.recommendedMode
          : base.recommendedMode;

      const resolvedSchool = obj.schoolName?.trim() || base.schoolName;
      const domainPreview =
        obj.subdomainPreview?.trim() ||
        (validMode === 'saas'
          ? 'app.tatapabsen.id'
          : validMode === 'whitelabel'
            ? slugifySchoolSubdomain(resolvedSchool)
            : `Server lokal gedung ${resolvedSchool}`);

      recommendation = {
        recommendedMode: validMode,
        modeTitle: MODE_TITLES[validMode],
        domainPreview,
        schoolName: resolvedSchool,
        schoolLevel: obj.schoolLevel?.trim() || base.schoolLevel,
        studentScale: obj.studentScale?.trim() || base.studentScale,
        gateCount: obj.gateCount?.trim() || base.gateCount,
        kioskEstimate: obj.kioskEstimate?.trim() || base.kioskEstimate,
        offlineNote: obj.offlineNote?.trim() || base.offlineNote,
        activationEstimate: obj.activationEstimate?.trim() || base.activationEstimate,
        primaryPain: obj.primaryPain?.trim() || base.primaryPain,
        procurementPath: obj.procurementPath?.trim() || base.procurementPath,
        reasons:
          Array.isArray(obj.reasons) && obj.reasons.length >= 2
            ? obj.reasons.filter((r): r is string => typeof r === 'string' && r.trim().length > 0).slice(0, 3)
            : base.reasons,
        whatsappSummary: obj.whatsappSummary?.trim() || base.whatsappSummary,
      };
    } catch {
      recommendation = null;
    }
  }

  return {
    text: cleaned || 'Terima kasih atas informasinya. Mari lanjutkan ke detail berikutnya.',
    chips,
    recommendation,
  };
}

export async function requestLiveAdvisorTurn(params: {
  history: ChatTurn[];
  selectedModeLabel?: string;
  answers: AdvisorAnswers;
}): Promise<ParsedAiResponse | null> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 11000);

  try {
    // The router API key lives only on the server (landing/server.mjs).
    const proxyEndpoint = AI_PROXY_URL || '/api/advisor/chat';
    const res = await fetch(proxyEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: params.history,
        selectedModeLabel: params.selectedModeLabel,
      }),
      signal: controller.signal,
    });

    window.clearTimeout(timeoutId);
    if (!res.ok) return null;

    const data = (await res.json()) as { content?: string };
    if (typeof data.content !== 'string' || !data.content.trim()) return null;

    return {
      ...parseRawModelOutput(data.content, params.answers),
      provider: 'live',
    };
  } catch {
    window.clearTimeout(timeoutId);
    return null;
  }
}
