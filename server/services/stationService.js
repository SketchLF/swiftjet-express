// Station management (Admin: "Manage stations").
import { DISTRICTS } from '../config.js';
import { badRequest, conflict, notFound } from './errors.js';
import { normalizePhone, isValidHkPhone, text } from './validation.js';
import { newId } from './util.js';

export const listStations = (db) => db.prepare('SELECT * FROM stations ORDER BY city, station_code').all();

export const getStation = (db, id) => (id ? db.prepare('SELECT * FROM stations WHERE station_id = ?').get(id) : null);

/**
 * The station that serves a district: a station located in that district if one exists,
 * otherwise the first station in the same region.
 */
export function stationForDistrict(db, district) {
  const exact = db.prepare('SELECT * FROM stations WHERE district = ? ORDER BY station_code LIMIT 1').get(district);
  if (exact) return exact;
  const region = DISTRICTS[district]?.region;
  return db.prepare('SELECT * FROM stations WHERE city = ? ORDER BY station_code LIMIT 1').get(region) || null;
}

function validateStation(input) {
  const errors = {};
  const v = {
    station_code: text(input.station_code).toUpperCase(),
    station_name: text(input.station_name),
    station_name_zh: text(input.station_name_zh) || null,
    district: text(input.district),
    manager_name: text(input.manager_name) || null,
    contact_phone: normalizePhone(input.contact_phone) || null,
  };
  if (!/^[A-Z0-9-]{3,12}$/.test(v.station_code)) errors.station_code = 'invalid';
  if (!v.station_name) errors.station_name = 'required';
  if (!DISTRICTS[v.district]) errors.district = 'invalid_district';
  if (v.contact_phone && !isValidHkPhone(v.contact_phone)) errors.contact_phone = 'invalid_phone';
  if (Object.keys(errors).length) throw badRequest('validation_failed', 'Please correct the highlighted fields', errors);
  v.city = DISTRICTS[v.district].region;
  return v;
}

export function createStation(db, input, id = newId('ST')) {
  const v = validateStation(input);
  if (db.prepare('SELECT 1 FROM stations WHERE station_code = ?').get(v.station_code)) {
    throw conflict('code_taken', 'Station code already exists');
  }
  db.prepare(
    `INSERT INTO stations (station_id, station_code, station_name, station_name_zh, city, district, manager_name, contact_phone)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, v.station_code, v.station_name, v.station_name_zh, v.city, v.district, v.manager_name, v.contact_phone);
  return getStation(db, id);
}

export function updateStation(db, id, input) {
  const current = getStation(db, id);
  if (!current) throw notFound('Station not found');
  const v = validateStation({ ...current, ...input });
  const clash = db.prepare('SELECT 1 FROM stations WHERE station_code = ? AND station_id <> ?').get(v.station_code, id);
  if (clash) throw conflict('code_taken', 'Station code already exists');
  db.prepare(
    `UPDATE stations SET station_code = ?, station_name = ?, station_name_zh = ?, city = ?, district = ?,
       manager_name = ?, contact_phone = ? WHERE station_id = ?`,
  ).run(v.station_code, v.station_name, v.station_name_zh, v.city, v.district, v.manager_name, v.contact_phone, id);
  return getStation(db, id);
}
