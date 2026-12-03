// Driver dispatch & field operations (DriverTask) plus admin transit / exception handling.
import { tx } from '../db/database.js';
import { transition, requireOrder, getOrder } from './orderService.js';
import { markCollected } from './settlementService.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { newId, nowIso, hkStartOfDayIso } from './util.js';
import { text } from './validation.js';

export const driverForUser = (db, userId) => db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(userId);

export function listDrivers(db, { now = nowIso() } = {}) {
  const today = hkStartOfDayIso(now);
  return db
    .prepare(
      `SELECT d.*,
         (SELECT COUNT(*) FROM driver_tasks t WHERE t.driver_id = d.driver_id AND t.task_status = 'assigned') AS active_tasks,
         (SELECT COUNT(*) FROM driver_tasks t WHERE t.driver_id = d.driver_id AND t.task_status = 'completed' AND t.completed_at >= ?) AS completed_today
       FROM drivers d ORDER BY d.area, d.name`,
    )
    .all(today);
}

const NEEDS_STATUS = { pickup: 'pending_pickup', delivery: 'line_haul' };

/**
 * Admin assigns pickup or delivery tasks to a driver. Pickup needs Pending Pickup,
 * delivery needs Line-Haul Transit. Re-assigning cancels the old open task.
 * Returns one result per tracking number so a batch can partly succeed.
 */
export function dispatch(db, admin, { trackingNumbers = [], driverId, taskType }, { now = nowIso(), taskIds = [] } = {}) {
  if (!['pickup', 'delivery'].includes(taskType)) throw badRequest('validation_failed', 'Choose pickup or delivery', { task_type: 'invalid' });
  const driver = db.prepare('SELECT * FROM drivers WHERE driver_id = ?').get(driverId);
  if (!driver) throw badRequest('validation_failed', 'Choose a driver', { driver_id: 'required' });
  if (driver.status !== 'available') throw conflict('driver_off_duty', `${driver.name} is off duty`);
  const list = [...new Set(trackingNumbers.map((t) => String(t).trim().toUpperCase()).filter(Boolean))];
  if (!list.length) throw badRequest('validation_failed', 'Select at least one parcel', { tracking_numbers: 'required' });

  return tx(db, () => {
    let active = db.prepare("SELECT COUNT(*) AS n FROM driver_tasks WHERE driver_id = ? AND task_status = 'assigned'").get(driverId).n;
    return list.map((tn, i) => {
      const order = getOrder(db, tn);
      if (!order) return { tracking_number: tn, ok: false, error: 'not_found' };
      if (order.status !== NEEDS_STATUS[taskType]) return { tracking_number: tn, ok: false, error: 'wrong_status', status: order.status };
      const existing = db
        .prepare("SELECT * FROM driver_tasks WHERE tracking_number = ? AND task_type = ? AND task_status = 'assigned'")
        .get(tn, taskType);
      if (existing?.driver_id === driverId) return { tracking_number: tn, ok: false, error: 'already_assigned' };
      if (active >= driver.daily_capacity) return { tracking_number: tn, ok: false, error: 'capacity_full' };
      if (existing) {
        db.prepare("UPDATE driver_tasks SET task_status = 'cancelled', completed_at = ?, note = 'Reassigned' WHERE task_id = ?").run(now, existing.task_id);
      }
      const taskId = taskIds[i] || newId('T');
      db.prepare(
        `INSERT INTO driver_tasks (task_id, tracking_number, driver_id, task_type, task_status, assigned_by, assigned_at)
         VALUES (?, ?, ?, ?, 'assigned', ?, ?)`,
      ).run(taskId, tn, driverId, taskType, admin.user_id, now);
      db.prepare(`UPDATE orders SET ${taskType}_driver = ?, updated_at = ? WHERE tracking_number = ?`).run(driverId, now, tn);
      active += 1;
      return { tracking_number: tn, ok: true, task_id: taskId };
    });
  });
}

/** Drivers only ever see their own tasks (NFR-01 role isolation). */
export function tasksForDriver(db, driverUser, { scope = 'active', now = nowIso() } = {}) {
  const driver = driverForUser(db, driverUser.user_id);
  if (!driver) throw forbidden('No driver profile for this account');
  const where = scope === 'done' ? "t.task_status IN ('completed', 'failed') AND t.completed_at >= ?" : "t.task_status = 'assigned'";
  const params = scope === 'done' ? [driver.driver_id, hkStartOfDayIso(now)] : [driver.driver_id];
  const tasks = db
    .prepare(
      `SELECT t.*, o.status AS order_status, o.service, o.item_type, o.weight, o.payment_method, o.shipping_fee, o.remark,
         o.sender_name, o.sender_phone, o.sender_district, o.sender_address,
         o.recipient_name, o.recipient_phone, o.recipient_district, o.recipient_address, o.estimated_delivery
       FROM driver_tasks t JOIN orders o ON o.tracking_number = t.tracking_number
       WHERE t.driver_id = ? AND ${where} ORDER BY t.assigned_at ASC`,
    )
    .all(...params);
  const counts = db
    .prepare(
      `SELECT
         SUM(CASE WHEN task_type = 'pickup' AND task_status = 'assigned' THEN 1 ELSE 0 END) AS pickup,
         SUM(CASE WHEN task_type = 'delivery' AND task_status = 'assigned' THEN 1 ELSE 0 END) AS delivery,
         SUM(CASE WHEN task_status = 'completed' AND completed_at >= ? THEN 1 ELSE 0 END) AS done_today
       FROM driver_tasks WHERE driver_id = ?`,
    )
    .get(hkStartOfDayIso(now), driver.driver_id);
  return { driver, tasks, counts: { pickup: counts.pickup || 0, delivery: counts.delivery || 0, done_today: counts.done_today || 0 } };
}

function ownTask(db, driverUser, taskId, type) {
  const driver = driverForUser(db, driverUser.user_id);
  const task = db.prepare('SELECT * FROM driver_tasks WHERE task_id = ?').get(taskId);
  // Another driver's task looks exactly like a missing one.
  if (!driver || !task || task.driver_id !== driver.driver_id) throw notFound('Task not found');
  if (task.task_status !== 'assigned') throw conflict('task_closed', 'This task is already closed');
  if (type && task.task_type !== type) throw conflict('wrong_task_type', `This is not a ${type} task`);
  return task;
}

function checkScan(task, scanned) {
  if (String(scanned || '').trim().toUpperCase() !== task.tracking_number) {
    throw badRequest('scan_mismatch', 'Scanned number does not match this parcel', { scanned: 'scan_mismatch' });
  }
}

const closeTask = (db, taskId, status, now, note = null) =>
  db.prepare('UPDATE driver_tasks SET task_status = ?, completed_at = ?, note = COALESCE(?, note) WHERE task_id = ?').run(status, now, note, taskId);

/** Driver scans the parcel at the sender: Pending Pickup → Picked Up. */
export function confirmPickup(db, driverUser, taskId, { scanned }, { now = nowIso() } = {}) {
  return tx(db, () => {
    const task = ownTask(db, driverUser, taskId, 'pickup');
    checkScan(task, scanned);
    const order = transition(db, task.tracking_number, 'picked_up', { actorId: driverUser.user_id, now });
    closeTask(db, taskId, 'completed', now);
    return order;
  });
}

/** Driver loads the parcel at the destination station: Line-Haul → Out for Delivery. */
export function startDelivery(db, driverUser, taskId, { scanned }, { now = nowIso() } = {}) {
  return tx(db, () => {
    const task = ownTask(db, driverUser, taskId, 'delivery');
    checkScan(task, scanned);
    return transition(db, task.tracking_number, 'out_for_delivery', { actorId: driverUser.user_id, now });
  });
}

/** Proof of delivery: Out for Delivery → Delivered (records signer). COD becomes "collected". */
export function completeDelivery(db, driverUser, taskId, { signed_by, proof_note }, { now = nowIso() } = {}) {
  const signer = text(signed_by);
  if (!signer) throw badRequest('validation_failed', 'Enter who signed for the parcel', { signed_by: 'required' });
  return tx(db, () => {
    const task = ownTask(db, driverUser, taskId, 'delivery');
    const order = transition(db, task.tracking_number, 'delivered', {
      actorId: driverUser.user_id,
      now,
      note: proof_note ? text(proof_note).slice(0, 200) : null,
      extra: { signed_by: signer, proof_note: text(proof_note) || null, delivered_at: now },
    });
    closeTask(db, taskId, 'completed', now);
    markCollected(db, task.tracking_number);
    return order;
  });
}

/** Recipient signs for the parcel themself (use case "Receive Parcel"). */
export function recipientSign(db, user, tn, { now = nowIso() } = {}) {
  return tx(db, () => {
    const order = requireOrder(db, tn);
    if (user.role !== 'recipient' || order.recipient_phone !== user.phone) throw forbidden('This parcel is not addressed to you');
    if (order.status !== 'out_for_delivery') throw conflict('cannot_sign', 'You can sign only when the parcel is out for delivery');
    const updated = transition(db, tn, 'delivered', {
      actorId: user.user_id,
      now,
      note: 'Signed by recipient',
      extra: { signed_by: user.name, delivered_at: now },
    });
    db.prepare("UPDATE driver_tasks SET task_status = 'completed', completed_at = ? WHERE tracking_number = ? AND task_type = 'delivery' AND task_status = 'assigned'").run(now, tn);
    markCollected(db, tn);
    return updated;
  });
}

/**
 * Driver reports a problem. Delivery task → Delivery Exception.
 * A failed pickup leaves the order in Pending Pickup so dispatch can reassign it.
 */
export function reportException(db, driverUser, taskId, { reason }, { now = nowIso() } = {}) {
  const why = text(reason);
  if (!why) throw badRequest('validation_failed', 'Enter a reason', { reason: 'required' });
  return tx(db, () => {
    const task = ownTask(db, driverUser, taskId);
    const order = requireOrder(db, task.tracking_number);
    closeTask(db, taskId, 'failed', now, why);
    if (task.task_type === 'pickup') {
      db.prepare('UPDATE orders SET pickup_driver = NULL, updated_at = ? WHERE tracking_number = ?').run(now, order.tracking_number);
      return getOrder(db, order.tracking_number);
    }
    return transition(db, task.tracking_number, 'delivery_exception', {
      actorId: driverUser.user_id,
      now,
      note: why,
      extra: { exception_reason: why },
    });
  });
}

/** Admin transit desk: batch "arrive at station" (Picked Up → Sorting) or "dispatch line haul" (Sorting → Line-Haul). */
export function batchTransit(db, admin, { trackingNumbers = [], action }, { now = nowIso() } = {}) {
  const to = { arrive: 'sorting', linehaul: 'line_haul' }[action];
  if (!to) throw badRequest('validation_failed', 'Unknown transit action', { action: 'invalid' });
  const list = [...new Set(trackingNumbers.map((t) => String(t).trim().toUpperCase()).filter(Boolean))];
  if (!list.length) throw badRequest('validation_failed', 'Select at least one parcel', { tracking_numbers: 'required' });
  return list.map((tn) => {
    try {
      const order = transition(db, tn, to, { actorId: admin.user_id, now });
      return { tracking_number: tn, ok: true, status: order.status };
    } catch (err) {
      return { tracking_number: tn, ok: false, error: err.code || 'error', message: err.message };
    }
  });
}

/**
 * Admin resolves a Delivery Exception:
 *  - resume: back to the stage it came from. Resuming "out for delivery" re-creates a delivery task (re-delivery).
 *  - return: return approved → Returning.
 */
export function resolveException(db, admin, tn, { action, note }, { now = nowIso() } = {}) {
  return tx(db, () => {
    const order = requireOrder(db, tn);
    if (order.status !== 'delivery_exception') throw conflict('not_exception', 'This parcel is not in Delivery Exception');
    if (action === 'return') {
      return transition(db, tn, 'returning', { actorId: admin.user_id, now, note: text(note) || 'Return to shipper approved' });
    }
    if (action !== 'resume') throw badRequest('validation_failed', 'Choose resume or return', { action: 'invalid' });
    const updated = transition(db, tn, order.previous_status, { actorId: admin.user_id, now, note: text(note) || 'Exception resolved' });
    if (order.previous_status === 'out_for_delivery' && order.delivery_driver) {
      db.prepare(
        `INSERT INTO driver_tasks (task_id, tracking_number, driver_id, task_type, task_status, assigned_by, assigned_at, note)
         VALUES (?, ?, ?, 'delivery', 'assigned', ?, ?, 'Re-delivery')`,
      ).run(newId('T'), tn, order.delivery_driver, admin.user_id, now);
    }
    return updated;
  });
}

/** Shipper received the returned parcel: Returning → Returned. */
export const markReturned = (db, admin, tn, { now = nowIso() } = {}) =>
  transition(db, tn, 'returned', { actorId: admin.user_id, now, note: 'Returned to shipper' });
