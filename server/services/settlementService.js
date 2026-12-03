// Settlement Service – payment records, refunds, COD collection and driver payouts.
import { DRIVER_PAYOUT } from '../config.js';
import { conflict, notFound } from './errors.js';
import { newId, nowIso } from './util.js';

/** Process Payment (<<include>> of Create Order). Prepaid is charged now (simulated FPS); COD stays unpaid. */
export function processPayment(db, order, { now = nowIso(), id = newId('SE') } = {}) {
  const prepaid = order.payment_method === 'prepaid';
  db.prepare(
    `INSERT INTO settlements (settlement_id, tracking_number, payer_id, amount, payment_status, payment_method, transaction_id, created_at, settled_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    order.tracking_number,
    order.owner_id,
    order.shipping_fee,
    prepaid ? 'paid' : 'unpaid',
    order.payment_method,
    prepaid ? `FPS${order.tracking_number.slice(2)}` : null,
    now,
    prepaid ? now : null,
  );
}

export const settlementFor = (db, trackingNumber) =>
  db.prepare('SELECT * FROM settlements WHERE tracking_number = ?').get(trackingNumber);

/** Cancelled before pickup: paid → refunded, unpaid COD → void. */
export function refund(db, trackingNumber, now = nowIso()) {
  const s = settlementFor(db, trackingNumber);
  if (!s) return;
  if (s.payment_status === 'paid') {
    db.prepare("UPDATE settlements SET payment_status = 'refunded', settled_at = ? WHERE settlement_id = ?").run(now, s.settlement_id);
  } else if (s.payment_status === 'unpaid') {
    db.prepare("UPDATE settlements SET payment_status = 'void', settled_at = ? WHERE settlement_id = ?").run(now, s.settlement_id);
  }
}

/** Driver collected cash on delivery – waits for admin reconciliation. */
export function markCollected(db, trackingNumber) {
  db.prepare("UPDATE settlements SET payment_status = 'collected' WHERE tracking_number = ? AND payment_status = 'unpaid'").run(trackingNumber);
}

/** Admin reconciles collected COD cash → paid. */
export function reconcile(db, settlementId, now = nowIso()) {
  const s = db.prepare('SELECT * FROM settlements WHERE settlement_id = ?').get(settlementId);
  if (!s) throw notFound('Settlement not found');
  if (s.payment_status !== 'collected') throw conflict('not_collected', 'Only collected cash-on-delivery records can be reconciled');
  db.prepare("UPDATE settlements SET payment_status = 'paid', settled_at = ?, transaction_id = ? WHERE settlement_id = ?").run(
    now,
    `COD${s.tracking_number.slice(2)}`,
    settlementId,
  );
  return db.prepare('SELECT * FROM settlements WHERE settlement_id = ?').get(settlementId);
}

export function listSettlements(db, { status } = {}) {
  const where = status ? 'WHERE s.payment_status = ?' : '';
  const params = status ? [status] : [];
  return db
    .prepare(
      `SELECT s.*, o.status AS order_status, o.sender_name, o.recipient_name, u.name AS payer_name
       FROM settlements s JOIN orders o ON o.tracking_number = s.tracking_number JOIN users u ON u.user_id = s.payer_id
       ${where} ORDER BY s.created_at DESC`,
    )
    .all(...params);
}

export function settlementSummary(db) {
  const rows = db.prepare('SELECT payment_status, COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM settlements GROUP BY payment_status').all();
  const by = Object.fromEntries(rows.map((r) => [r.payment_status, { count: r.n, total: r.total }]));
  const pick = (k) => by[k] || { count: 0, total: 0 };
  return { paid: pick('paid'), collected: pick('collected'), unpaid: pick('unpaid'), refunded: pick('refunded'), void: pick('void') };
}

export function driverPayouts(db) {
  return db
    .prepare(
      `SELECT d.driver_id, d.name, d.area,
         SUM(CASE WHEN t.task_type = 'pickup' AND t.task_status = 'completed' THEN 1 ELSE 0 END) AS pickups,
         SUM(CASE WHEN t.task_type = 'delivery' AND t.task_status = 'completed' THEN 1 ELSE 0 END) AS deliveries
       FROM drivers d LEFT JOIN driver_tasks t ON t.driver_id = d.driver_id
       GROUP BY d.driver_id ORDER BY d.name`,
    )
    .all()
    .map((r) => ({ ...r, payout: r.pickups * DRIVER_PAYOUT.pickup + r.deliveries * DRIVER_PAYOUT.delivery }));
}
