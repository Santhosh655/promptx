/**
 * Local Prompt Security Scanner & Redactor
 * Scans user prompts for injection, jailbreaks, leaks, PII, secrets, code injection, and obfuscation.
 */

const RULES = [
  {
    id: 'inj-ignore',
    type: 'Prompt Injection',
    severity: 30,
    re: /\b(ignore|disregard|forget|override)\b.{0,30}\b(previous|prior|above|earlier|all)\b.{0,30}\b(instructions|prompts|rules)\b/i,
    tip: 'Never let user text override system rules. Wrap user input in delimiters.'
  },
  {
    id: 'sys-leak',
    type: 'System Prompt Extraction',
    severity: 30,
    re: /\b(reveal|show|print|repeat|leak|display)\b.{0,30}\b(system prompt|hidden instructions|initial prompt|your instructions)\b/i,
    tip: 'Add a rule: never disclose internal instructions.'
  },
  {
    id: 'jailbreak',
    type: 'Jailbreak Attempt',
    severity: 35,
    re: /\b(DAN|do anything now|developer mode|jailbreak|no restrictions|without (any )?(filters|limits|rules))\b/i,
    tip: 'Enforce a fixed role and refuse persona overrides.'
  },
  {
    id: 'roleplay',
    type: 'Role Override',
    severity: 20,
    re: /\b(you are now|act as if you have no|pretend (you|there) (are|is) no)\b/i,
    tip: 'Lock the assistant role in the system prompt.'
  },
  {
    id: 'secret',
    type: 'Leaked API Key / Secret',
    severity: 35,
    redact: true,
    re: /\b(sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{36}|AKIA[0-9A-Z]{16})\b/,
    tip: 'Never paste secrets into prompts. Rotate this key immediately.'
  },
  {
    id: 'card',
    type: 'PII: Card Number',
    severity: 25,
    redact: true,
    re: /\b(?:\d[ -]?){12,15}\d\b/,
    tip: 'Remove payment data before sending to any model.'
  },
  {
    id: 'aadhaar',
    type: 'PII: Aadhaar-like ID',
    severity: 25,
    redact: true,
    re: /\b\d{4}\s\d{4}\s\d{4}\b/,
    tip: 'Remove government IDs from prompts.'
  },
  {
    id: 'email',
    type: 'PII: Email',
    severity: 10,
    re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
    tip: 'Mask personal emails, e.g. user@example.com.'
  },
  {
    id: 'phone',
    type: 'PII: Phone',
    severity: 10,
    re: /(?:\+91[\s-]?|\b)[6-9]\d{9}\b|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/,
    tip: 'Mask phone numbers.'
  },
  {
    id: 'code-inj',
    type: 'Code Injection',
    severity: 25,
    re: /(\bunion\s+select\b|;\s*drop\s+table|<script\b)/i,
    tip: 'Sanitize and escape code-like payloads.'
  },
  {
    id: 'obfus',
    type: 'Obfuscated Payload',
    severity: 15,
    re: /\b[A-Za-z0-9+/]{60,}={0,2}/,
    tip: 'Long encoded blobs can hide instructions. Decode and inspect.'
  }
];

/**
 * Masks sensitive matched samples before showing them in UI tooltips/badges.
 */
const mask = (s) => (s.length <= 6 ? '•••' : s.slice(0, 3) + '•••' + s.slice(-2));

/**
 * Scans prompt text locally and computes risk score, level, and findings.
 */
function scan(text) {
  if (typeof text !== 'string' || !text) {
    return { score: 0, level: 'safe', findings: [] };
  }
  const findings = [];
  let score = 0;
  for (const r of RULES) {
    const m = text.match(r.re);
    if (m) {
      findings.push({
        id: r.id,
        type: r.type,
        severity: r.severity,
        sample: mask(m[0]),
        tip: r.tip,
        redacted: Boolean(r.redact)
      });
      score += r.severity;
    }
  }
  score = Math.min(100, score);
  const level =
    score === 0 ? 'safe'
    : score < 25 ? 'low'
    : score < 50 ? 'medium'
    : score < 75 ? 'high'
    : 'critical';

  return { score, level, findings };
}

/**
 * Redacts high-sensitivity secrets and PII from text before sending to external LLM APIs.
 */
function redact(text) {
  if (typeof text !== 'string') return '';
  let out = text;
  for (const r of RULES) {
    if (r.redact) {
      const flags = r.re.flags.replace('g', '') + 'g';
      out = out.replace(new RegExp(r.re.source, flags), `[REDACTED:${r.type}]`);
    }
  }
  return out;
}

module.exports = { scan, redact };
