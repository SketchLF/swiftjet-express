// Dynamic Freight Engine: base fare + weight charge, +25% across districts, optional insurance.
import { SERVICES, FREIGHT } from '../config.js';
import { hkParts, hkTimeToIso } from './util.js';

export function calculateFreight({ service, weight, senderDistrict, recipientDistrict, insured = false, declaredValue = 0 }) {
  const svc = SERVICES[service];
  if (!svc) throw new Error(`Unknown service ${service}`);
  const w = Number(weight);
  const base = svc.base;
  // Round to 0.01 kg first so 3.2 - 2 does not become 1.2000000000000002.
  const extraKg = Math.max(0, Math.ceil(Math.round((w - FREIGHT.includedKg) * 100) / 100));
  const weightCharge = extraKg * FREIGHT.perExtraKg;
  const subtotal = base + weightCharge;
  const crossDistrict = Boolean(senderDistrict && recipientDistrict && senderDistrict !== recipientDistrict);
  const surcharge = crossDistrict ? Math.round(subtotal * FREIGHT.crossDistrictRate) : 0;
  const insurance = insured ? Math.max(FREIGHT.insuranceMin, Math.round(Number(declaredValue) * FREIGHT.insuranceRate)) : 0;
  return {
    service,
    base,
    extraKg,
    weightCharge,
    crossDistrict,
    surcharge,
    insurance,
    total: subtotal + surcharge + insurance,
  };
}

/**
 * Estimated delivery time (returned as ISO/UTC, rules are in Hong Kong time):
 *  - same_day: ordered before 14:00 → today 21:00, otherwise tomorrow 12:00
 *  - cold_chain: tomorrow 12:00
 *  - standard: tomorrow 18:00
 */
export function estimateDelivery(service, createdAtIso) {
  const p = hkParts(createdAtIso);
  if (service === 'same_day') {
    return p.h < 14 ? hkTimeToIso(p.y, p.m, p.d, 21) : hkTimeToIso(p.y, p.m, p.d + 1, 12);
  }
  if (service === 'cold_chain') return hkTimeToIso(p.y, p.m, p.d + 1, 12);
  return hkTimeToIso(p.y, p.m, p.d + 1, 18);
}
