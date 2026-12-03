import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STRINGS } from './strings.js';

const LangContext = createContext(null);
const KEY = 'swiftjet_lang';

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => (localStorage.getItem(KEY) === 'zh' ? 'zh' : 'en'));
  useEffect(() => {
    localStorage.setItem(KEY, lang);
    document.documentElement.lang = lang === 'zh' ? 'zh-HK' : 'en';
  }, [lang]);

  /** t('ms.footer', { count: 3 }) – falls back to English, then to the key itself. */
  const t = useCallback(
    (key, vars) => {
      let s = STRINGS[lang][key] ?? STRINGS.en[key];
      if (s === undefined) {
        if (import.meta.env.DEV) console.warn(`[i18n] missing key ${key}`);
        return key;
      }
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
      return s;
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

/** Translate an API error: field codes and error codes have their own strings. */
export function errorText(t, err) {
  if (!err) return '';
  const key = `apiErr.${err.code}`;
  const s = t(key);
  return s === key ? err.message : s;
}

export function fieldError(t, code) {
  if (!code) return '';
  const key = `fieldErr.${code}`;
  const s = t(key);
  return s === key ? code : s;
}

// System-generated notes are stored in English; show them in the reader's language.
const SYSTEM_NOTES = { 'Signed by recipient': 'note.signedByRecipient', 'Returned to shipper': 'note.returnedToShipper', 'Re-delivery': 'note.redelivery' };
export const noteText = (t, note) => (SYSTEM_NOTES[note] ? t(SYSTEM_NOTES[note]) : note);
