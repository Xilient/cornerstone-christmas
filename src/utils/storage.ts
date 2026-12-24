import { DEFAULT_CONFIG, type ForbiddenRule, type RandomizerConfig } from '../types/randomizer';

const STORAGE_KEY = 'cornerstone_christmas_config_v1';

function sanitizeRules(raw: unknown): ForbiddenRule[] {
  if (!Array.isArray(raw)) return [];
  const rules: ForbiddenRule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const a = typeof obj.a === 'string' ? obj.a.trim() : '';
    const b = typeof obj.b === 'string' ? obj.b.trim() : '';
    if (!a || !b || a === b) continue;
    rules.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id : `${a}__${b}__${Math.random().toString(36).slice(2, 7)}`,
      a,
      b,
      bidirectional: typeof obj.bidirectional === 'boolean' ? obj.bidirectional : true,
    });
  }
  return rules;
}

export function sanitizeConfig(raw: unknown): RandomizerConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_CONFIG;
  const obj = raw as Record<string, unknown>;
  const rangeObj = (obj.numberRange && typeof obj.numberRange === 'object'
    ? obj.numberRange
    : {}) as Record<string, unknown>;

  const startRaw = Number(rangeObj.start);
  const endRaw = Number(rangeObj.end);
  const start = Number.isFinite(startRaw) ? Math.max(-999, Math.min(9999, Math.floor(startRaw))) : 1;
  const end = Number.isFinite(endRaw) ? Math.max(-999, Math.min(9999, Math.floor(endRaw))) : 20;

  const excluded = Array.isArray(rangeObj.excluded)
    ? rangeObj.excluded.map((n) => Number(n)).filter((n) => Number.isFinite(n))
    : [];

  const customNumbers = Array.isArray(rangeObj.customNumbers)
    ? rangeObj.customNumbers.map((s) => String(s).trim()).filter(Boolean)
    : [];

  const names = Array.isArray(obj.names)
    ? obj.names.map((n) => String(n).trim()).filter(Boolean)
    : DEFAULT_CONFIG.names;

  return {
    eventTitle:
      typeof obj.eventTitle === 'string' && obj.eventTitle.trim()
        ? obj.eventTitle.trim()
        : DEFAULT_CONFIG.eventTitle,
    eventSubtitle:
      typeof obj.eventSubtitle === 'string'
        ? obj.eventSubtitle.trim()
        : DEFAULT_CONFIG.eventSubtitle,
    participantMode: obj.participantMode === 'names' ? 'names' : 'numbers',
    numberRange: { start, end, excluded, customNumbers },
    names,
    pairingStyle: obj.pairingStyle === 'partner-pairs' ? 'partner-pairs' : 'gift-exchange',
    noReciprocalSwaps: Boolean(obj.noReciprocalSwaps),
    chainOrder: typeof obj.chainOrder === 'boolean' ? obj.chainOrder : true,
    forbiddenRules: sanitizeRules(obj.forbiddenRules),
    soundEnabled: typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : true,
  };
}

export function loadConfig(): RandomizerConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return sanitizeConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(config: RandomizerConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Encode config into base64url string safe for URL hash query params.
 */
export function encodeConfigToBase64Url(config: RandomizerConfig): string {
  const json = JSON.stringify(config);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Decode config from a base64url string, or return null if invalid.
 */
export function decodeConfigFromBase64Url(encoded: string): RandomizerConfig | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return sanitizeConfig(JSON.parse(json));
  } catch {
    return null;
  }
}

/**
 * Build a shareable URL containing the encoded configuration.
 */
export function buildShareUrl(config: RandomizerConfig, targetRoute: '/' | '/setup' = '/'): string {
  const encoded = encodeConfigToBase64Url(config);
  const base = `${window.location.origin}${window.location.pathname}`;
  const routePart = targetRoute === '/setup' ? '#/setup' : '#/';
  return `${base}${routePart}?cfg=${encoded}`;
}

/**
 * Extract `?cfg=` from the hash if present.
 */
export function readConfigFromHash(): RandomizerConfig | null {
  const hash = window.location.hash;
  const qIndex = hash.indexOf('?');
  if (qIndex === -1) return null;
  const params = new URLSearchParams(hash.slice(qIndex + 1));
  const cfg = params.get('cfg');
  if (!cfg) return null;
  return decodeConfigFromBase64Url(cfg);
}

export function formatPairLabel(
  label: string,
  mode: RandomizerConfig['participantMode']
): string {
  if (mode === 'numbers' && /^\d+$/.test(label)) {
    return `#${label}`;
  }
  return label;
}

export function createRuleId(): string {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
