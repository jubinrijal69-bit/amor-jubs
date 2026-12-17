import { GoogleGenAI } from '@google/genai';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  category?: 'harassment' | 'scam' | 'inappropriate' | 'underage' | 'spam';
  method: 'deterministic' | 'gemini_and_deterministic';
}

const SCAM_PATTERNS: RegExp[] = [
  /\b(send\s+(me\s+)?(bitcoin|btc|eth|crypto|usdt|gift\s*card|money|cashapp|venmo|zelle|wire))\b/i,
  /\b(telegram|whatsapp)\s*[@:]?\s*[a-z0-9_]{4,}/i,
  /\b(sugar\s*(daddy|mommy|baby)|weekly\s*allowance|cash\s*app\s*flip|crypto\s*investment)\b/i,
  /(bit\.ly|tinyurl\.com|t\.me\/|wa\.me\/)/i,
];

const HARASSMENT_PATTERNS: RegExp[] = [
  /\b(kill\s+yourself|kys|i\s+will\s+(hurt|kill|find|dox)\s+you)\b/i,
  /\b(rape|molest|non-?consensual)\b/i,
  /\b(stupid\s+bitch|worthless\s+slut|fuck\s+off\s+and\s+die)\b/i,
];

const UNDERAGE_PATTERNS: RegExp[] = [
  /\b(i['’]?m|i\s+am)\s+(1[0-7]|[1-9])\s*(years?\s*old|yo|y\/o)?\b/i,
  /\b(under\s*18|underage|high\s*school\s*(freshman|sophomore|junior)|middle\s*school)\b/i,
];

const EXPLICIT_SOLICITATION_PATTERNS: RegExp[] = [
  /\b(escort|full\s*service\s*rate|incall|outcall|paid\s*meet|buy\s*my\s*(nudes|onlyfans|content))\b/i,
];

let cachedGenAI: GoogleGenAI | null = null;
function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return null;
  }
  if (!cachedGenAI) {
    cachedGenAI = new GoogleGenAI({ apiKey });
  }
  return cachedGenAI;
}

export function isAiModerationAvailable(): boolean {
  return getGenAIClient() !== null;
}

export async function moderateContent(
  text: string,
  context: 'chat' | 'bio' = 'chat',
): Promise<ModerationResult> {
  const normalized = text.trim();
  if (!normalized) {
    return { allowed: true, method: 'deterministic' };
  }

  for (const rx of UNDERAGE_PATTERNS) {
    if (rx.test(normalized)) {
      return {
        allowed: false,
        category: 'underage',
        reason: 'Content suggesting an underage participant is strictly prohibited on this 18+ platform.',
        method: 'deterministic',
      };
    }
  }

  for (const rx of HARASSMENT_PATTERNS) {
    if (rx.test(normalized)) {
      return {
        allowed: false,
        category: 'harassment',
        reason: 'Message blocked by harassment and safety protection.',
        method: 'deterministic',
      };
    }
  }

  for (const rx of SCAM_PATTERNS) {
    if (rx.test(normalized)) {
      return {
        allowed: false,
        category: 'scam',
        reason: 'Message blocked: external off-platform solicitation, financial requests, or suspicious links are not allowed.',
        method: 'deterministic',
      };
    }
  }

  for (const rx of EXPLICIT_SOLICITATION_PATTERNS) {
    if (rx.test(normalized)) {
      return {
        allowed: false,
        category: 'inappropriate',
        reason: 'Message blocked: commercial solicitation and paid services are prohibited.',
        method: 'deterministic',
      };
    }
  }

  // Optional Gemini safety evaluation if GEMINI_API_KEY is configured on server
  const ai = getGenAIClient();
  if (ai && normalized.length >= 12) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Classify this user-submitted ${context} text on an 18+ consenting adult dating/chat app. Respond ONLY with JSON {"safe": boolean, "category": "ok"|"harassment"|"scam"|"inappropriate"|"underage", "reason": string}. Block harassment, threats, hate speech, financial scams, phishing, non-consensual sexual aggression, or underage references. Allow normal adult flirting and friendly conversation.\n\nText: ${JSON.stringify(normalized.slice(0, 600))}`,
        config: {
          responseMimeType: 'application/json',
        },
      });
      const raw = response.text?.trim();
      if (raw) {
        const parsed = JSON.parse(raw) as {
          safe?: boolean;
          category?: 'harassment' | 'scam' | 'inappropriate' | 'underage' | 'ok';
          reason?: string;
        };
        if (parsed.safe === false && parsed.category && parsed.category !== 'ok') {
          return {
            allowed: false,
            category: parsed.category,
            reason:
              parsed.reason ||
              'Content flagged by automated safety moderation.',
            method: 'gemini_and_deterministic',
          };
        }
      }
      return { allowed: true, method: 'gemini_and_deterministic' };
    } catch {
      // Fail open to deterministic checks if AI moderation service is unreachable
      return { allowed: true, method: 'deterministic' };
    }
  }

  return { allowed: true, method: 'deterministic' };
}
