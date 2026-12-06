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
  applyPerformanceModeToDocument,
  readBrowserDeviceCapabilities,
  readStoredPerformancePref,
  resolvePerformanceMode,
  writeStoredPerformancePref,
  type EffectivePerformanceMode,
  type PerformanceModePreference,
} from '../utils/devicePerformance';

type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  perfPreference: PerformanceModePreference;
  effectivePerfMode: EffectivePerformanceMode;
  setPerfPreference: (next: PerformanceModePreference) => void;
}

const LEGACY_THEME_STORAGE_KEY = 'fixia_theme_mode';

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(resolveSystemTheme);
  const [perfPreference, setPerfPreferenceState] = useState<PerformanceModePreference>(
    readStoredPerformancePref,
  );
  const [effectivePerfMode, setEffectivePerfMode] = useState<EffectivePerformanceMode>(() =>
    resolvePerformanceMode(readStoredPerformancePref(), readBrowserDeviceCapabilities()),
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      window.localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const applyFromMedia = (matches: boolean) => {
      const next: ThemeMode = matches ? 'dark' : 'light';
      setTheme(next);
      document.documentElement.classList.toggle('dark', matches);
    };

    applyFromMedia(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      applyFromMedia(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const resolved = resolvePerformanceMode(perfPreference, readBrowserDeviceCapabilities());
    setEffectivePerfMode(resolved);
    applyPerformanceModeToDocument(resolved);
  }, [perfPreference]);

  const setPerfPreference = useCallback((next: PerformanceModePreference) => {
    setPerfPreferenceState(next);
    writeStoredPerformancePref(next);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme: () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark')),
      perfPreference,
      effectivePerfMode,
      setPerfPreference,
    }),
    [theme, perfPreference, effectivePerfMode, setPerfPreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
