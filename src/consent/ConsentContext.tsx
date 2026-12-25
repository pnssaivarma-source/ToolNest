import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  clearStoredConsent,
  DEFAULT_PREFERENCES,
  readStoredConsent,
  saveStoredConsent,
  type ConsentPreferences,
  type StoredConsentRecord,
} from './consentManager';
import { applyConsentToScripts } from './scriptController';

interface ConsentContextValue {
  consentRecord: StoredConsentRecord | null;
  preferences: ConsentPreferences;
  bannerVisible: boolean;
  preferencesOpen: boolean;
  acceptAll: () => void;
  rejectOptional: () => void;
  saveCustomPreferences: (optional: { analytics: boolean; advertising: boolean }) => void;
  openPreferences: () => void;
  closePreferencesWithoutConsent: () => void;
  resetConsentDecision: () => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);
const OpenPreferencesContext = createContext<() => void>(() => {});

export function ConsentProvider({ children }: { children: ReactNode }) {
  // Keep initial SSR + first client hydration pass identical to avoid mismatch.
  const [consentRecord, setConsentRecord] = useState<StoredConsentRecord | null>(null);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  useEffect(() => {
    const stored = readStoredConsent();
    applyConsentToScripts(stored);
    setConsentRecord(stored);
    if (!stored) {
      setBannerVisible(true);
    }
  }, []);

  const acceptAll = useCallback(() => {
    const updated = saveStoredConsent('accepted_all', {
      analytics: true,
      advertising: true,
    });
    setConsentRecord(updated);
    applyConsentToScripts(updated);
    setBannerVisible(false);
    setPreferencesOpen(false);
  }, []);

  const rejectOptional = useCallback(() => {
    const updated = saveStoredConsent('rejected_optional', {
      analytics: false,
      advertising: false,
    });
    setConsentRecord(updated);
    applyConsentToScripts(updated);
    setBannerVisible(false);
    setPreferencesOpen(false);
  }, []);

  const saveCustomPreferences = useCallback(
    (optional: { analytics: boolean; advertising: boolean }) => {
      const updated = saveStoredConsent('custom', optional);
      setConsentRecord(updated);
      applyConsentToScripts(updated);
      setBannerVisible(false);
      setPreferencesOpen(false);
    },
    [],
  );

  const openPreferences = useCallback(() => {
    setPreferencesOpen(true);
  }, []);

  // Closing the modal or pressing Escape never grants optional consent.
  const closePreferencesWithoutConsent = useCallback(() => {
    setPreferencesOpen(false);
  }, []);

  const resetConsentDecision = useCallback(() => {
    clearStoredConsent();
    setConsentRecord(null);
    applyConsentToScripts(null);
    setBannerVisible(true);
    setPreferencesOpen(false);
  }, []);

  const value = useMemo<ConsentContextValue>(
    () => ({
      consentRecord,
      preferences: consentRecord?.preferences ?? DEFAULT_PREFERENCES,
      bannerVisible,
      preferencesOpen,
      acceptAll,
      rejectOptional,
      saveCustomPreferences,
      openPreferences,
      closePreferencesWithoutConsent,
      resetConsentDecision,
    }),
    [
      consentRecord,
      bannerVisible,
      preferencesOpen,
      acceptAll,
      rejectOptional,
      saveCustomPreferences,
      openPreferences,
      closePreferencesWithoutConsent,
      resetConsentDecision,
    ],
  );

  return (
    <OpenPreferencesContext.Provider value={openPreferences}>
      <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>
    </OpenPreferencesContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOpenConsentPreferences(): () => void {
  return useContext(OpenPreferencesContext);
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConsent(): ConsentContextValue {
  const ctx = useContext(ConsentContext);
  if (!ctx) {
    throw new Error('useConsent must be used inside a ConsentProvider.');
  }
  return ctx;
}
