// Address book (Shipper: "Manage Address") – at most one default address per user (TC-04).
import { DISTRICTS } from '../config.js';
import { tx } from '../db/database.js';
import { badRequest, notFound } from './errors.js';
import { normalizePhone, isValidHkPhone, text } from './validation.js';
import { newId, nowIso } from './util.js';

export const listAddresses = (db, userId) =>
  db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC').all(userId).map(toApi);

const toApi = (a) => a && { ...a, is_default: Boolean(a.is_default) };

function validate(input) {
  const errors = {};
  const v = {
    contact_name: text(input.contact_name),
    phone: normalizePhone(input.phone),
    district: text(input.district),
    detail_address: text(input.detail_address),
    tag: text(input.tag).slice(0, 20) || null,
  };
  if (!v.contact_name) errors.contact_name = 'required';
  if (!v.phone) errors.phone = 'required';
  else if (!isValidHkPhone(v.phone)) errors.phone = 'invalid_phone';
  if (!DISTRICTS[v.district]) errors.district = v.district ? 'invalid_district' : 'required';
  if (!v.detail_address) errors.detail_address = 'required';
  else if (v.detail_address.length < 5) errors.detail_address = 'too_short';
  if (Object.keys(errors).length) throw badRequest('validation_failed', 'Please correct the highlighted fields', errors);
  v.city = DISTRICTS[v.district].region;
  return v;
}

function own(db, userId, addressId) {
  const a = db.prepare('SELECT * FROM addresses WHERE address_id = ? AND user_id = ?').get(addressId, userId);
  if (!a) throw notFound('Address not found');
  return a;
}

export function createAddress(db, userId, input, { now = nowIso(), id = newId('AD') } = {}) {
  const v = validate(input);
  return tx(db, () => {
    const isFirst = !db.prepare('SELECT 1 FROM addresses WHERE user_id = ?').get(userId);
    const makeDefault = Boolean(input.is_default) || isFirst;
    if (makeDefault) db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(userId);
    db.prepare(
      `INSERT INTO addresses (address_id, user_id, contact_name, phone, city, district, detail_address, is_default, tag, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, userId, v.contact_name, v.phone, v.city, v.district, v.detail_address, makeDefault ? 1 : 0, v.tag, now);
    return toApi(own(db, userId, id));
  });
}

export function updateAddress(db, userId, addressId, input) {
  const current = own(db, userId, addressId);
  const v = validate({ ...current, ...input });
  return tx(db, () => {
    db.prepare('UPDATE addresses SET contact_name = ?, phone = ?, city = ?, district = ?, detail_address = ?, tag = ? WHERE address_id = ?').run(
      v.contact_name, v.phone, v.city, v.district, v.detail_address, v.tag, addressId,
    );
    if (input.is_default) setDefault(db, userId, addressId);
    return toApi(own(db, userId, addressId));
  });
}

/** Setting a new default clears the old one in the same transaction. */
export function setDefault(db, userId, addressId) {
  return tx(db, () => {
    own(db, userId, addressId);
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(userId);
    db.prepare('UPDATE addresses SET is_default = 1 WHERE address_id = ?').run(addressId);
    return listAddresses(db, userId);
  });
}

export function deleteAddress(db, userId, addressId) {
  return tx(db, () => {
    const a = own(db, userId, addressId);
    db.prepare('DELETE FROM addresses WHERE address_id = ?').run(addressId);
    if (a.is_default) {
      const next = db.prepare('SELECT address_id FROM addresses WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(userId);
      if (next) db.prepare('UPDATE addresses SET is_default = 1 WHERE address_id = ?').run(next.address_id);
    }
  });
}

/** Called when a shipper ticks "save to address book" while creating an order. */
export function saveAddressIfNew(db, userId, party, now) {
  const exists = db
    .prepare('SELECT 1 FROM addresses WHERE user_id = ? AND phone = ? AND detail_address = ?')
    .get(userId, party.phone, party.detail_address);
  if (!exists) createAddress(db, userId, party, { now });
}
