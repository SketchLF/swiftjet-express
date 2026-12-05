// Order Service – create, view, cancel and move orders through the state machine.
import { DISTRICTS, MAX_BATCH_TRACKING } from '../config.js';
import { tx } from '../db/database.js';
import { assertTransition, allowedNext, isTerminal, OPERATION_STATES } from './stateMachine.js';
import { calculateFreight, estimateDelivery } from './freight.js';
import { validateOrderInput } from './validation.js';
import { stationForDistrict, getStation } from './stationService.js';
import { addLog, logsFor } from './trackingLogService.js';
import { processPayment, refund, settlementFor } from './settlementService.js';
import { saveAddressIfNew } from './addressService.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { nowIso, randomTrackingNumber, TRACKING_PATTERN } from './util.js';

export const STATUS_GROUPS = {
  pending: ['pending_pickup'],
  transit: ['picked_up', 'sorting', 'line_haul'],
  delivering: ['out_for_delivery'],
  delivered: ['delivered'],
  exception: ['delivery_exception', 'returning', 'returned'],
  cancelled: ['cancelled'],
};

export function generateTrackingNumber(db) {
  for (let i = 0; i < 10; i += 1) {
    const tn = randomTrackingNumber();
    if (!db.prepare('SELECT 1 FROM orders WHERE tracking_number = ?').get(tn)) return tn;
  }
  throw new Error('Could not generate a unique tracking number');
}

export const getOrder = (db, tn) => db.prepare('SELECT * FROM orders WHERE tracking_number = ?').get(String(tn || '').toUpperCase());

export function requireOrder(db, tn) {
  const order = getOrder(db, tn);
  if (!order) throw notFound('Order not found');
  return order;
}

const districtLabel = (key) => ({ en: DISTRICTS[key]?.en ?? key, zh: DISTRICTS[key]?.zh ?? key });
const stationLabel = (db, id) => {
  const s = getStation(db, id);
  return s ? { en: s.station_name, zh: s.station_name_zh || s.station_name } : null;
};

/** Where a status event happens. Public tracking shows only these district/station-level labels. */
function locationFor(db, order, status, stationId) {
  const origin = stationLabel(db, order.origin_station);
  const dest = stationLabel(db, order.dest_station);
  switch (status) {
    case 'pending_pickup':
    case 'picked_up':
    case 'cancelled':
    case 'returned':
      return districtLabel(order.sender_district);
    case 'sorting':
      return origin || districtLabel(order.sender_district);
    case 'line_haul':
      if (!origin || !dest) return districtLabel(order.recipient_district);
      if (order.origin_station === order.dest_station) return { en: `${origin.en} (local route)`, zh: `${origin.zh}（同區路線）` };
      return { en: `${origin.en} → ${dest.en}`, zh: `${origin.zh} → ${dest.zh}` };
    case 'out_for_delivery':
      return dest || districtLabel(order.recipient_district);
    case 'delivered':
      return districtLabel(order.recipient_district);
    default:
      return stationLabel(db, stationId) || districtLabel(order.sender_district);
  }
}

/** Which station holds the parcel after entering a status. */
function stationAfter(order, status) {
  switch (status) {
    case 'sorting':
    case 'line_haul':
    case 'returned':
      return order.origin_station;
    case 'out_for_delivery':
    case 'delivered':
      return order.dest_station;
    case 'pending_pickup':
    case 'picked_up':
    case 'cancelled':
      return null;
    default:
      return order.station;
  }
}

const EXTRA_FIELDS = ['signed_by', 'proof_note', 'delivered_at', 'cancel_reason', 'exception_reason', 'pickup_driver', 'delivery_driver'];

/**
 * The only function that changes an order's status.
 * Validates against the state diagram, writes a TrackingLog entry, and uses a
 * compare-and-set update so two people cannot move the same parcel at once.
 */
export function transition(db, tn, to, { actorId = null, now = nowIso(), note = null, extra = {} } = {}) {
  return tx(db, () => {
    const order = requireOrder(db, tn);
    assertTransition(order.status, to, order.previous_status);
    const station = stationAfter(order, to);
    const fields = { status: to, station, updated_at: now };
    if (to === 'delivery_exception') fields.previous_status = order.status;
    else if (order.status === 'delivery_exception') fields.previous_status = null;
    for (const k of EXTRA_FIELDS) if (extra[k] !== undefined) fields[k] = extra[k];

    const cols = Object.keys(fields);
    const result = db
      .prepare(`UPDATE orders SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE tracking_number = ? AND status = ?`)
      .run(...cols.map((c) => fields[c]), order.tracking_number, order.status);
    if (result.changes !== 1) throw conflict('concurrent_update', 'This parcel was just updated by someone else. Please refresh.');

    const loc = locationFor(db, order, to, station);
    addLog(db, {
      trackingNumber: order.tracking_number,
      statusNode: to,
      location: loc.en,
      locationZh: loc.zh,
      description: note,
      operatorId: actorId,
      timestamp: now,
    });
    return getOrder(db, order.tracking_number);
  });
}

/** Create Order (<<include>> freight calculation, waybill number and Process Payment). */
export function createOrder(db, user, input, { now = nowIso(), trackingNumber } = {}) {
  const v = validateOrderInput(input);
  const quote = calculateFreight({
    service: v.service,
    weight: v.weight,
    senderDistrict: v.sender_district,
    recipientDistrict: v.recipient_district,
    insured: v.insured,
    declaredValue: v.declared_value,
  });
  return tx(db, () => {
    const tn = trackingNumber || generateTrackingNumber(db);
    const origin = stationForDistrict(db, v.sender_district);
    const dest = stationForDistrict(db, v.recipient_district);
    db.prepare(
      `INSERT INTO orders (tracking_number, owner_id, status, service, item_type,
         sender_name, sender_phone, sender_city, sender_district, sender_address,
         recipient_name, recipient_phone, recipient_city, recipient_district, recipient_address,
         weight, dimensions, declared_value, insured, payment_method, shipping_fee,
         origin_station, dest_station, estimated_delivery, remark, created_at, updated_at)
       VALUES (?, ?, 'pending_pickup', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      tn, user.user_id, v.service, v.item_type,
      v.sender_name, v.sender_phone, v.sender_city, v.sender_district, v.sender_address,
      v.recipient_name, v.recipient_phone, v.recipient_city, v.recipient_district, v.recipient_address,
      v.weight, v.dimensions, v.declared_value, v.insured ? 1 : 0, v.payment_method, quote.total,
      origin?.station_id ?? null, dest?.station_id ?? null, estimateDelivery(v.service, now), v.remark, now, now,
    );
    const loc = districtLabel(v.sender_district);
    addLog(db, { trackingNumber: tn, statusNode: 'pending_pickup', location: loc.en, locationZh: loc.zh, operatorId: user.user_id, timestamp: now });
    const order = getOrder(db, tn);
    processPayment(db, order, { now, channel: v.payment_channel });
    if (input.save_sender) saveAddressIfNew(db, user.user_id, partyOf(v, 'sender'), now);
    if (input.save_recipient) saveAddressIfNew(db, user.user_id, partyOf(v, 'recipient'), now);
    const s = settlementFor(db, tn);
    return { order, quote, settlement: { payment_status: s.payment_status, payment_method: s.payment_method, transaction_id: s.transaction_id } };
  });
}

const partyOf = (v, p) => ({
  contact_name: v[`${p}_name`],
  phone: v[`${p}_phone`],
  district: v[`${p}_district`],
  detail_address: v[`${p}_address`],
});

/** Shippers may cancel only while the parcel is still Pending Pickup. Admins may too. */
export function cancelOrder(db, user, tn, { reason = null, now = nowIso() } = {}) {
  return tx(db, () => {
    const order = requireOrder(db, tn);
    if (user.role !== 'admin' && order.owner_id !== user.user_id) throw forbidden('You can only cancel your own shipments');
    if (order.status !== 'pending_pickup') throw conflict('cannot_cancel', 'Shipments can only be cancelled before pickup');
    const updated = transition(db, tn, 'cancelled', {
      actorId: user.user_id,
      now,
      note: reason,
      extra: { cancel_reason: reason || 'Cancelled by shipper' },
    });
    db.prepare("UPDATE driver_tasks SET task_status = 'cancelled', completed_at = ? WHERE tracking_number = ? AND task_status = 'assigned'").run(now, tn);
    refund(db, tn, now);
    return updated;
  });
}

/** Who may open the full (unmasked) parcel record. */
export function canView(db, user, order) {
  if (!user || !order) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'shipper') return order.owner_id === user.user_id;
  if (user.role === 'recipient') return order.recipient_phone === user.phone;
  if (user.role === 'driver') {
    return Boolean(
      db
        .prepare('SELECT 1 FROM driver_tasks t JOIN drivers d ON d.driver_id = t.driver_id WHERE t.tracking_number = ? AND d.user_id = ?')
        .get(order.tracking_number, user.user_id),
    );
  }
  return false;
}

const driverInfo = (db, id) => (id ? db.prepare('SELECT driver_id, name, phone, vehicle, area FROM drivers WHERE driver_id = ?').get(id) : null);

export function orderDetail(db, user, tn) {
  const order = requireOrder(db, tn);
  if (!canView(db, user, order)) throw forbidden('You do not have access to this shipment');
  const settlement = settlementFor(db, order.tracking_number);
  return {
    ...order,
    insured: Boolean(order.insured),
    estimated_delivery: isTerminal(order.status) ? null : order.estimated_delivery,
    timeline: logsFor(db, order.tracking_number),
    pickup_driver_info: driverInfo(db, order.pickup_driver),
    delivery_driver_info: driverInfo(db, order.delivery_driver),
    origin_station_info: getStation(db, order.origin_station),
    dest_station_info: getStation(db, order.dest_station),
    settlement: settlement && {
      payment_status: settlement.payment_status,
      payment_method: settlement.payment_method,
      amount: settlement.amount,
      transaction_id: settlement.transaction_id,
    },
    tickets: db.prepare('SELECT ticket_id, category, status, created_at FROM tickets WHERE tracking_number = ? ORDER BY created_at DESC').all(order.tracking_number),
    tasks:
      user.role === 'admin'
        ? db.prepare('SELECT t.*, d.name AS driver_name FROM driver_tasks t JOIN drivers d ON d.driver_id = t.driver_id WHERE t.tracking_number = ? ORDER BY assigned_at').all(order.tracking_number)
        : undefined,
    allowed_next: user.role === 'admin' ? allowedNext(order.status, order.previous_status) : undefined,
    can_cancel: order.status === 'pending_pickup' && (user.role === 'admin' || order.owner_id === user.user_id),
  };
}

/** Privacy-safe view for public tracking (NFR-02): status, districts and station-level timeline only. */
export function publicView(db, order) {
  const timeline = logsFor(db, order.tracking_number).map((l) => ({
    status_node: l.status_node,
    location: l.location,
    location_zh: l.location_zh,
    timestamp: l.timestamp,
  }));
  return {
    tracking_number: order.tracking_number,
    status: order.status,
    service: order.service,
    item_type: order.item_type,
    weight: order.weight,
    from: { city: order.sender_city, district: order.sender_district },
    to: { city: order.recipient_city, district: order.recipient_district },
    created_at: order.created_at,
    estimated_delivery: isTerminal(order.status) ? null : order.estimated_delivery,
    delivered_at: order.delivered_at,
    latest: timeline[timeline.length - 1] || null,
    timeline,
  };
}

/** Public, no-login tracking for one or many numbers (TC-01). Never throws on bad input. */
export function publicTrack(db, raw) {
  const queries = [...new Set(String(raw ?? '').toUpperCase().split(/[\s,;]+/).filter(Boolean))];
  if (queries.length > MAX_BATCH_TRACKING) {
    throw badRequest('too_many', `You can track up to ${MAX_BATCH_TRACKING} numbers at once`);
  }
  return queries.map((query) => {
    if (!TRACKING_PATTERN.test(query)) return { query, result: 'invalid' };
    const order = getOrder(db, query);
    if (!order) return { query, result: 'not_found' };
    return { query, result: 'found', parcel: publicView(db, order) };
  });
}

function statusFilter(status) {
  if (!status || status === 'all') return null;
  return STATUS_GROUPS[status] || [status];
}

export function listForShipper(db, user, { status, q } = {}) {
  const where = ['o.owner_id = ?'];
  const params = [user.user_id];
  const statuses = statusFilter(status);
  if (statuses) {
    where.push(`o.status IN (${statuses.map(() => '?').join(',')})`);
    params.push(...statuses);
  }
  if (q) {
    where.push('(o.tracking_number LIKE ? OR o.recipient_name LIKE ?)');
    params.push(`%${q.trim().toUpperCase()}%`, `%${q.trim()}%`);
  }
  return db
    .prepare(
      `SELECT o.*, s.payment_method AS payment_channel
       FROM orders o LEFT JOIN settlements s ON s.tracking_number = o.tracking_number
       WHERE ${where.join(' AND ')} ORDER BY o.created_at DESC`,
    )
    .all(...params);
}

export function listForRecipient(db, user) {
  return db
    .prepare(
      `SELECT o.*, d.name AS delivery_driver_name, d.phone AS delivery_driver_phone
       FROM orders o LEFT JOIN drivers d ON d.driver_id = o.delivery_driver
       WHERE o.recipient_phone = ? AND o.status <> 'cancelled' ORDER BY o.created_at DESC`,
    )
    .all(user.phone)
    .map((o) => ({ ...o, estimated_delivery: isTerminal(o.status) ? null : o.estimated_delivery }));
}

export function adminList(db, { status, q, district } = {}) {
  const where = ['1 = 1'];
  const params = [];
  const statuses = statusFilter(status);
  if (statuses) {
    where.push(`o.status IN (${statuses.map(() => '?').join(',')})`);
    params.push(...statuses);
  }
  if (q) {
    const like = `%${q.trim()}%`;
    where.push('(o.tracking_number LIKE ? OR o.sender_name LIKE ? OR o.recipient_name LIKE ? OR o.sender_phone LIKE ? OR o.recipient_phone LIKE ?)');
    params.push(`%${q.trim().toUpperCase()}%`, like, like, like, like);
  }
  if (district) {
    where.push('(o.sender_district = ? OR o.recipient_district = ?)');
    params.push(district, district);
  }
  return db
    .prepare(
      `SELECT o.*, pd.name AS pickup_driver_name, dd.name AS delivery_driver_name, s.payment_method AS payment_channel
       FROM orders o LEFT JOIN drivers pd ON pd.driver_id = o.pickup_driver LEFT JOIN drivers dd ON dd.driver_id = o.delivery_driver
       LEFT JOIN settlements s ON s.tracking_number = o.tracking_number
       WHERE ${where.join(' AND ')} ORDER BY o.created_at DESC LIMIT 500`,
    )
    .all(...params);
}

export const IN_TRANSIT_STATES = OPERATION_STATES;
