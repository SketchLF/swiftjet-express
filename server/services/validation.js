import { DISTRICTS, SERVICES, ITEM_TYPES, PAYMENT_METHODS, PAYMENT_CHANNELS, FREIGHT } from '../config.js';
import { badRequest } from './errors.js';

/** "+852 9123-4567" → "91234567". Returns '' when the input is empty. */
export function normalizePhone(input) {
  let s = String(input ?? '').replace(/[\s\-()]/g, '');
  if (s.startsWith('+852')) s = s.slice(4);
  else if (s.startsWith('852') && s.length === 11) s = s.slice(3);
  return s;
}

/** Hong Kong 8-digit mobile/landline numbers start with 2-9. Mobiles start with 4-9. */
export const isValidHkPhone = (phone) => /^[2-9]\d{7}$/.test(phone);

export const text = (v) => String(v ?? '').trim();

/** Validate one party (sender or recipient) of an order. Adds errors under prefix.*. */
function validateParty(input, prefix, errors) {
  const name = text(input[`${prefix}_name`]);
  const phone = normalizePhone(input[`${prefix}_phone`]);
  const district = text(input[`${prefix}_district`]);
  const address = text(input[`${prefix}_address`]);
  if (!name) errors[`${prefix}_name`] = 'required';
  else if (name.length > 60) errors[`${prefix}_name`] = 'too_long';
  if (!phone) errors[`${prefix}_phone`] = 'required';
  else if (!isValidHkPhone(phone)) errors[`${prefix}_phone`] = 'invalid_phone';
  if (!district) errors[`${prefix}_district`] = 'required';
  else if (!DISTRICTS[district]) errors[`${prefix}_district`] = 'invalid_district';
  if (!address) errors[`${prefix}_address`] = 'required';
  else if (address.length < 5) errors[`${prefix}_address`] = 'too_short';
  else if (address.length > 160) errors[`${prefix}_address`] = 'too_long';
  return {
    [`${prefix}_name`]: name,
    [`${prefix}_phone`]: phone,
    [`${prefix}_city`]: DISTRICTS[district]?.region ?? '',
    [`${prefix}_district`]: district,
    [`${prefix}_address`]: address,
  };
}

/** Validate a "create shipment" request. Throws 400 with per-field error codes (TC-03). */
export function validateOrderInput(input = {}) {
  const errors = {};
  const value = {
    ...validateParty(input, 'sender', errors),
    ...validateParty(input, 'recipient', errors),
  };

  value.service = text(input.service) || 'standard';
  if (!SERVICES[value.service]) errors.service = 'invalid';

  value.item_type = text(input.item_type) || 'parcel';
  if (!ITEM_TYPES.includes(value.item_type)) errors.item_type = 'invalid';

  value.weight = Number(input.weight);
  if (!Number.isFinite(value.weight) || value.weight <= 0) errors.weight = 'invalid_weight';
  else if (value.weight > FREIGHT.maxWeightKg) errors.weight = 'too_heavy';

  value.dimensions = text(input.dimensions) || null;
  if (value.dimensions && !/^\d{1,3}x\d{1,3}x\d{1,3}$/.test(value.dimensions)) errors.dimensions = 'invalid_dimensions';

  value.declared_value = input.declared_value === undefined || input.declared_value === '' ? 0 : Number(input.declared_value);
  if (!Number.isFinite(value.declared_value) || value.declared_value < 0) errors.declared_value = 'invalid';

  value.insured = Boolean(input.insured);
  if (value.insured && value.declared_value <= 0) errors.declared_value = 'required_for_insurance';

  value.payment_method = text(input.payment_method) || 'prepaid';
  if (!PAYMENT_METHODS.includes(value.payment_method)) errors.payment_method = 'invalid';
  value.payment_channel = null;
  if (value.payment_method === 'prepaid') {
    value.payment_channel = text(input.payment_channel).toLowerCase() || 'fps';
    if (!PAYMENT_CHANNELS.includes(value.payment_channel)) errors.payment_channel = 'invalid';
  }

  value.remark = text(input.remark).slice(0, 200) || null;

  if (value.sender_phone && value.sender_phone === value.recipient_phone && value.sender_address === value.recipient_address) {
    errors.recipient_address = 'same_as_sender';
  }

  if (Object.keys(errors).length) throw badRequest('validation_failed', 'Please correct the highlighted fields', errors);
  return value;
}
