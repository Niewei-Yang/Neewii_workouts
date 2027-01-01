import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import { messages, type Locale } from '../i18n';

const LocaleContext = createContext({
  locale: 'zh' as Locale,
  setLocale: (_locale: Locale) => {},
  t: (key: string) => messages.zh[key] || key,
});
export function LocaleProvider({
  children,
  initialLocale,
  dashboard = false,
  requested,
}: {
  children: ReactNode;
  initialLocale?: Locale;
  dashboard?: boolean;
  requested?: string | null;
}) {
  const [savedLocale, setLocale] = useState<Locale>(() => {
    if (initialLocale) return initialLocale;
    try {
      const saved =
        (dashboard ? localStorage.getItem('dashboard-language') : null) ??
        localStorage.getItem('dashboard-locale');
      if (dashboard && (saved === 'fr' || saved === 'ja')) return saved;
      return saved === 'en' ? 'en' : 'zh';
    } catch {
      return 'zh';
    }
  });
  const locale =
    requested === 'zh' ||
    requested === 'en' ||
    requested === 'fr' ||
    requested === 'ja'
      ? requested
      : savedLocale;
  const updateLocale = useCallback(
    (value: Locale) => {
      setLocale(value);
      try {
        localStorage.setItem(
          dashboard ? 'dashboard-language' : 'dashboard-locale',
          value
        );
      } catch {
        /* The selector also works without browser storage. */
      }
    },
    [dashboard]
  );
  const t = useCallback(
    (key: string) => messages[locale][key] ?? key,
    [locale]
  );
  return (
    <LocaleContext.Provider value={{ locale, setLocale: updateLocale, t }}>
      {children}
    </LocaleContext.Provider>
  );
}
export const useLocale = () => useContext(LocaleContext);
