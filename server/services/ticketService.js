// Ticket Service – Report Issue (shipper/recipient) and Handle Tickets (admin).
import { TICKET_CATEGORIES, TICKET_STATUSES } from '../config.js';
import { requireOrder, canView } from './orderService.js';
import { badRequest, forbidden, notFound } from './errors.js';
import { newId, nowIso } from './util.js';
import { text } from './validation.js';

export function createTicket(db, user, input = {}, { now = nowIso(), id = newId('TK') } = {}) {
  const errors = {};
  const category = text(input.category);
  const description = text(input.description);
  if (!TICKET_CATEGORIES.includes(category)) errors.category = 'required';
  if (description.length < 5) errors.description = description ? 'too_short' : 'required';
  if (!text(input.tracking_number)) errors.tracking_number = 'required';
  if (Object.keys(errors).length) throw badRequest('validation_failed', 'Please correct the highlighted fields', errors);
  const order = requireOrder(db, input.tracking_number);
  if (!['shipper', 'recipient'].includes(user.role) || !canView(db, user, order)) {
    throw forbidden('You can only report issues for your own parcels');
  }
  db.prepare(
    `INSERT INTO tickets (ticket_id, tracking_number, category, description, reporter_id, reporter_name, reporter_phone, reporter_role, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
  ).run(id, order.tracking_number, category, description.slice(0, 1000), user.user_id, user.name, user.phone, user.role, now, now);
  return getTicket(db, id);
}

export const getTicket = (db, id) => db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(id);

export const myTickets = (db, user) =>
  db.prepare('SELECT * FROM tickets WHERE reporter_id = ? ORDER BY created_at DESC').all(user.user_id);

export function listTickets(db, { status } = {}) {
  const where = status && status !== 'all' ? 'WHERE t.status = ?' : '';
  return db
    .prepare(
      `SELECT t.*, o.status AS order_status, u.name AS handler_name
       FROM tickets t JOIN orders o ON o.tracking_number = t.tracking_number LEFT JOIN users u ON u.user_id = t.handled_by
       ${where} ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, t.created_at DESC`,
    )
    .all(...(where ? [status] : []));
}

/** Admin moves a ticket to in_progress or resolved. Resolving needs a written resolution. */
export function updateTicket(db, admin, id, input = {}, { now = nowIso() } = {}) {
  const t = getTicket(db, id);
  if (!t) throw notFound('Ticket not found');
  const status = text(input.status) || t.status;
  const resolution = text(input.resolution) || t.resolution;
  if (!TICKET_STATUSES.includes(status)) throw badRequest('validation_failed', 'Invalid status', { status: 'invalid' });
  if (status === 'resolved' && !resolution) throw badRequest('validation_failed', 'Write a resolution before resolving', { resolution: 'required' });
  db.prepare('UPDATE tickets SET status = ?, resolution = ?, handled_by = ?, updated_at = ? WHERE ticket_id = ?').run(
    status, resolution || null, admin.user_id, now, id,
  );
  return getTicket(db, id);
}
