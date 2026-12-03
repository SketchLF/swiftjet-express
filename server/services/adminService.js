// Admin dashboard figures and driver account management.
import { DISTRICTS } from '../config.js';
import { tx } from '../db/database.js';
import { createUser } from './authService.js';
import { badRequest, conflict } from './errors.js';
import { normalizePhone, isValidHkPhone, text } from './validation.js';
import { newId, nowIso, hkStartOfDayIso } from './util.js';

export function dashboardStats(db, { now = nowIso() } = {}) {
  const byStatus = Object.fromEntries(db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all().map((r) => [r.status, r.n]));
  const n = (s) => byStatus[s] || 0;
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  return {
    total_orders: one('SELECT COUNT(*) AS n FROM orders').n,
    today_orders: one('SELECT COUNT(*) AS n FROM orders WHERE created_at >= ?', hkStartOfDayIso(now)).n,
    pending_pickup: n('pending_pickup'),
    unassigned_pickup: one("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending_pickup' AND pickup_driver IS NULL").n,
    in_transit: n('picked_up') + n('sorting') + n('line_haul'),
    awaiting_delivery_driver: one(
      "SELECT COUNT(*) AS n FROM orders o WHERE status = 'line_haul' AND NOT EXISTS (SELECT 1 FROM driver_tasks t WHERE t.tracking_number = o.tracking_number AND t.task_type = 'delivery' AND t.task_status = 'assigned')",
    ).n,
    out_for_delivery: n('out_for_delivery'),
    delivered: n('delivered'),
    exceptions: n('delivery_exception') + n('returning'),
    open_tickets: one("SELECT COUNT(*) AS n FROM tickets WHERE status <> 'resolved'").n,
    revenue: one("SELECT COALESCE(SUM(amount), 0) AS s FROM settlements WHERE payment_status IN ('paid', 'collected')").s,
    by_status: byStatus,
  };
}

export function createDriver(db, input = {}, { now = nowIso() } = {}) {
  const errors = {};
  const name = text(input.name);
  const phone = normalizePhone(input.phone);
  const area = text(input.area);
  const capacity = Number(input.daily_capacity || 20);
  if (!name) errors.name = 'required';
  if (!isValidHkPhone(phone)) errors.phone = phone ? 'invalid_phone' : 'required';
  if (!['hk_island', 'kowloon', 'new_territories'].includes(area)) errors.area = 'required';
  if (!input.password || String(input.password).length < 6) errors.password = 'too_short';
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) errors.daily_capacity = 'invalid';
  if (Object.keys(errors).length) throw badRequest('validation_failed', 'Please correct the highlighted fields', errors);
  if (db.prepare("SELECT 1 FROM users WHERE phone = ? AND role = 'driver'").get(phone)) throw conflict('phone_taken', 'A driver with this phone already exists');
  return tx(db, () => {
    const user = createUser(db, { role: 'driver', name, phone, password: input.password }, { now });
    const driverId = newId('D');
    db.prepare('INSERT INTO drivers (driver_id, user_id, name, phone, area, vehicle, status, daily_capacity) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      driverId, user.user_id, name, phone, area, text(input.vehicle) || null, 'available', capacity,
    );
    return db.prepare('SELECT * FROM drivers WHERE driver_id = ?').get(driverId);
  });
}

export function setDriverStatus(db, driverId, status) {
  if (!['available', 'off_duty'].includes(status)) throw badRequest('validation_failed', 'Invalid status', { status: 'invalid' });
  db.prepare('UPDATE drivers SET status = ? WHERE driver_id = ?').run(status, driverId);
  return db.prepare('SELECT * FROM drivers WHERE driver_id = ?').get(driverId);
}

export const districtKeys = Object.keys(DISTRICTS);
