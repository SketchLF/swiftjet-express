import { useLang } from '../i18n.jsx';
import { DISTRICT_OPTIONS, REGION_KEYS, regionName } from '../format.js';

/** Region → district dropdown (shared address component). */
export default function DistrictSelect({ value, onChange, id }) {
  const { t, lang } = useLang();
  return (
    <select id={id} value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t('common.select')}</option>
      {REGION_KEYS.map((r) => (
        <optgroup key={r} label={regionName(r, lang)}>
          {DISTRICT_OPTIONS.filter((d) => d.region === r).map((d) => (
            <option key={d.key} value={d.key}>{d[lang]}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
