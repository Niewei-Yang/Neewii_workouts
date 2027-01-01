import { languageNames, type Locale, localize } from './Dashboard/i18n';

export default function LanguageSelect({
  value,
  onChange,
  report = false,
}: {
  value: Locale;
  onChange: (locale: Locale) => void;
  report?: boolean;
}) {
  return (
    <select
      className={
        report
          ? 'yr-language'
          : 'cursor-pointer bg-transparent text-sm text-[var(--color-text)]'
      }
      aria-label={localize(
        value,
        '选择语言',
        'Language',
        'Langue',
        '言語を選択'
      )}
      value={value}
      onChange={(event) => onChange(event.target.value as Locale)}
    >
      {Object.entries(languageNames)
        .filter(([code]) => !report || code !== 'en')
        .map(([code, name]) => (
          <option
            className="bg-[var(--color-card)]"
            key={code}
            lang={code}
            value={code}
          >
            {name}
          </option>
        ))}
    </select>
  );
}
