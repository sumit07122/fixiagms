import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

type ThemeMode = 'light' | 'dark';

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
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

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Clear legacy manual override so appearance always follows OS preference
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

  const value = useMemo(
    () => ({ theme, isDark: theme === 'dark' }),
    [theme],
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
