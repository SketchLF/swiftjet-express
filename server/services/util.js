import { randomInt, randomBytes } from 'node:crypto';

export const nowIso = () => new Date().toISOString();

/** Short readable id, e.g. "TK-3F9A1C". */
export const newId = (prefix) => `${prefix}-${randomBytes(3).toString('hex').toUpperCase()}`;

/** "SJ" + 10 random digits, e.g. SJ8823449102. */
export function randomTrackingNumber() {
  let digits = '';
  for (let i = 0; i < 10; i += 1) digits += randomInt(0, 10);
  return `SJ${digits}`;
}

export const TRACKING_PATTERN = /^SJ\d{10}$/;

/** Hong Kong time helpers (UTC+8, no daylight saving). */
const HK_OFFSET_MS = 8 * 60 * 60 * 1000;
export function hkParts(iso) {
  const d = new Date(new Date(iso).getTime() + HK_OFFSET_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours() };
}
export function hkTimeToIso(y, m, d, h, min = 0) {
  return new Date(Date.UTC(y, m, d, h, min) - HK_OFFSET_MS).toISOString();
}
export function hkStartOfDayIso(iso = nowIso()) {
  const p = hkParts(iso);
  return hkTimeToIso(p.y, p.m, p.d, 0);
}

/** Show the first character and the last 2 digits only: "W***", "9223 ****". */
export function maskName(name = '') {
  return name ? `${name.slice(0, 1)}${'*'.repeat(Math.max(2, name.length - 1))}` : '';
}
export function maskPhone(phone = '') {
  return phone.length === 8 ? `${phone.slice(0, 4)} ****` : '****';
}
