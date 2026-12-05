import { DISTRICTS, REGIONS, SERVICES } from '../../server/config.js';

// All times are shown in Hong Kong time (UTC+8) – NFR-04 Localization.
const TZ = 'Asia/Hong_Kong';

export function fmtDateTime(iso, lang = 'en') {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-HK' : 'en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso));
}

export function fmtShort(iso, lang = 'en') {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-HK' : 'en-GB', {
    timeZone: TZ, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso));
}

export const money = (n) => `HK$ ${Number(n || 0).toLocaleString('en-HK', { maximumFractionDigits: 0 })}`;

export const districtName = (key, lang = 'en') => DISTRICTS[key]?.[lang] ?? key ?? '—';
export const regionName = (key, lang = 'en') => REGIONS[key]?.[lang] ?? key ?? '—';
export const serviceName = (key, lang = 'en') => SERVICES[key]?.[lang] ?? key;

/** "SJ8823449102" → "SJ 8823 4491 02" */
export const prettyTn = (tn = '') => (tn.length === 12 ? `${tn.slice(0, 2)} ${tn.slice(2, 6)} ${tn.slice(6, 10)} ${tn.slice(10)}` : tn);

export const maskPhone = (p = '') => (p.length === 8 ? `${p.slice(0, 4)} ****` : p);
export const fmtPhone = (p = '') => (p.length === 8 ? `+852 ${p.slice(0, 4)} ${p.slice(4)}` : p);

export const DISTRICT_OPTIONS = Object.entries(DISTRICTS).map(([key, d]) => ({ key, ...d }));
export const REGION_KEYS = Object.keys(REGIONS);
export const SERVICE_KEYS = Object.keys(SERVICES);

/**
 * How money moves for one record: 'cod', a prepaid channel ('fps', 'card', 'octopus', …) or the older value
 * 'prepaid' (always FPS). Used where only the settlement's payment method is known.
 */
export const channelLabel = (t, channel) => (channel === 'cod' ? t('pay.cod') : !channel || channel === 'prepaid' ? t('pay.prepaid') : t(`pay.${channel}`));

/** Order payment for display: "Cash on delivery" or "Prepaid · Octopus". */
export const paymentLabel = (t, method, channel) =>
  method === 'cod' ? t('pay.cod') : !channel || channel === 'prepaid' ? t('pay.prepaid') : `${t('pay.prepaidShort')} · ${t(`pay.${channel}`)}`;

/** Lifecycle steps shown in progress bars (happy path). */
export const MAIN_STEPS = ['pending_pickup', 'picked_up', 'sorting', 'line_haul', 'out_for_delivery', 'delivered'];
