export type ConsentCategory = 'essential' | 'analytics' | 'advertising';
export type ConsentDecisionStatus =
  | 'unset'
  | 'accepted_all'
  | 'rejected_optional'
  | 'custom';

export interface ConsentPreferences {
  essential: true;
  analytics: boolean;
  advertising: boolean;
}

export interface StoredConsentRecord {
  version: number;
  status: ConsentDecisionStatus;
  preferences: ConsentPreferences;
  updatedAt: string;
}

export const CONSENT_STORAGE_KEY = 'toolspear-consent-v1';
export const CONSENT_VERSION = 1;
export const CONSENT_RETENTION_DAYS = 180;

export const DEFAULT_PREFERENCES: ConsentPreferences = {
  essential: true,
  analytics: false,
  advertising: false,
};

export const UNSET_CONSENT_RECORD: StoredConsentRecord = {
  version: CONSENT_VERSION,
  status: 'unset',
  preferences: { ...DEFAULT_PREFERENCES },
  updatedAt: '',
};

function isExpired(updatedAt: string, nowMs: number): boolean {
  const parsed = Date.parse(updatedAt);
  if (!Number.isFinite(parsed)) {
    return true;
  }
  const maxAgeMs = CONSENT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  return nowMs - parsed > maxAgeMs;
}

export function readStoredConsent(nowMs = Date.now()): StoredConsentRecord | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredConsentRecord>;
    if (
      parsed.version !== CONSENT_VERSION ||
      !parsed.preferences ||
      typeof parsed.updatedAt !== 'string' ||
      isExpired(parsed.updatedAt, nowMs)
    ) {
      return null;
    }
    if (
      parsed.status !== 'accepted_all' &&
      parsed.status !== 'rejected_optional' &&
      parsed.status !== 'custom'
    ) {
      return null;
    }
    return {
      version: CONSENT_VERSION,
      status: parsed.status,
      preferences: {
        essential: true,
        analytics: Boolean(parsed.preferences.analytics),
        advertising: Boolean(parsed.preferences.advertising),
      },
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function saveStoredConsent(
  status: Exclude<ConsentDecisionStatus, 'unset'>,
  optional: { analytics: boolean; advertising: boolean },
  now = new Date(),
): StoredConsentRecord {
  const record: StoredConsentRecord = {
    version: CONSENT_VERSION,
    status,
    preferences: {
      essential: true,
      analytics: Boolean(optional.analytics),
      advertising: Boolean(optional.advertising),
    },
    updatedAt: now.toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage quota or private-mode errors safely.
    }
  }
  return record;
}

export function clearStoredConsent(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
  }
}

export function hasCategoryConsent(
  record: StoredConsentRecord | null,
  category: ConsentCategory,
): boolean {
  if (category === 'essential') {
    return true;
  }
  if (!record || record.status === 'unset') {
    return false;
  }
  return Boolean(record.preferences[category]);
}
