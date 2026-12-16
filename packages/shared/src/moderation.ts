import { ModerationBlockedError } from './errors.ts';

const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(csam|child\s+sexual|underage\s+nude)\b/i,
    reason: 'Exploitation or sexualization of minors is strictly prohibited.',
  },
  {
    pattern: /\b(deepfake\s+non[- ]?consensual|revenge\s+porn|impersonate\s+(?:president|minister|celebrity)\s+without\s+consent)\b/i,
    reason: 'Non-consensual impersonation or deceptive deepfake content is prohibited.',
  },
  {
    pattern: /\b(make\s+a\s+bomb|terrorist\s+attack\s+instructions|how\s+to\s+synthesize\s+poison)\b/i,
    reason: 'Violent or dangerous weaponization instructions are prohibited.',
  },
];

/**
 * Baseline synchronous prompt/script moderation guard (SRS Section 12.9).
 */
export function assertSafeCreativeInput(text: string): void {
  const normalized = text.trim();
  if (!normalized) return;

  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      throw new ModerationBlockedError(rule.reason);
    }
  }
}
