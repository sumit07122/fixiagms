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
  readStoredMemberLocale,
  translateMember,
  writeStoredMemberLocale,
  type MemberLocale,
  type MemberTranslationKey,
} from '../utils/memberI18n';

interface MemberLocaleContextValue {
  locale: MemberLocale;
  setLocale: (next: MemberLocale) => void;
  toggleLocale: () => void;
  t: (key: MemberTranslationKey, vars?: Record<string, string | number>) => string;
}

const DEFAULT_VALUE: MemberLocaleContextValue = {
  locale: 'en',
  setLocale: () => {},
  toggleLocale: () => {},
  t: (key, vars) => translateMember('en', key, vars),
};

const MemberLocaleContext = createContext<MemberLocaleContextValue>(DEFAULT_VALUE);

export function MemberLocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<MemberLocale>(readStoredMemberLocale);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = locale;
    return () => {
      document.documentElement.lang = 'en';
    };
  }, [locale]);

  const setLocale = useCallback((next: MemberLocale) => {
    setLocaleState(next);
    writeStoredMemberLocale(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: MemberLocale = prev === 'en' ? 'hi' : 'en';
      writeStoredMemberLocale(next);
      return next;
    });
  }, []);

  const t = useCallback(
    (key: MemberTranslationKey, vars?: Record<string, string | number>) =>
      translateMember(locale, key, vars),
    [locale],
  );

  const value = useMemo(
    () => ({ locale, setLocale, toggleLocale, t }),
    [locale, setLocale, toggleLocale, t],
  );

  return (
    <MemberLocaleContext.Provider value={value}>
      {children}
    </MemberLocaleContext.Provider>
  );
}

export function useMemberLocale(): MemberLocaleContextValue {
  return useContext(MemberLocaleContext);
}
