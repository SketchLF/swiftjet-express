// TC-08 System test – One parcel through all four roles, end to end.
// Shipper creates → Admin dispatches pickup → Driver scans → Admin sorting & line haul →
// Admin dispatches delivery → Driver out for delivery → Recipient signs → Admin reconciles COD.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup, validOrder } from './helpers.js';

const { api, db, login } = setup();
const T = {};
let tn;
before(async () => {
  for (const k of ['shipper', 'recipient', 'admin', 'driverHk', 'driverKln']) T[k] = await login(k);
});

const myTask = async (driver, type) => {
  const res = await api.get('/api/driver/tasks').set('Authorization', T[driver]);
  return res.body.tasks.find((t) => t.tracking_number === tn && t.task_type === type);
};

describe('TC-08 End-to-end parcel lifecycle', () => {
  test('1. shipper creates a COD order', async () => {
    const res = await api.post('/api/shipper/orders').set('Authorization', T.shipper).send(validOrder({ payment_method: 'cod' }));
    assert.equal(res.status, 201);
    tn = res.body.order.tracking_number;
  });

  test('2. admin assigns the pickup to the HK Island driver', async () => {
    const res = await api.post('/api/admin/dispatch').set('Authorization', T.admin).send({ tracking_numbers: [tn], driver_id: 'D-001', task_type: 'pickup' });
    assert.equal(res.body.results[0].ok, true);
  });

  test('3. other drivers cannot see or act on the task (role isolation)', async () => {
    assert.equal(await myTask('driverKln', 'pickup'), undefined);
    const task = await myTask('driverHk', 'pickup');
    const res = await api.post(`/api/driver/tasks/${task.task_id}/pickup`).set('Authorization', T.driverKln).send({ scanned: tn });
    assert.equal(res.status, 404);
  });

  test('4. a wrong scan is refused; the right scan marks Picked Up', async () => {
    const task = await myTask('driverHk', 'pickup');
    const bad = await api.post(`/api/driver/tasks/${task.task_id}/pickup`).set('Authorization', T.driverHk).send({ scanned: 'SJ0000000000' });
    assert.equal(bad.status, 400);
    const ok = await api.post(`/api/driver/tasks/${task.task_id}/pickup`).set('Authorization', T.driverHk).send({ scanned: tn });
    assert.equal(ok.body.status, 'picked_up');
  });

  test('5. delivery cannot be dispatched before line haul', async () => {
    const res = await api.post('/api/admin/dispatch').set('Authorization', T.admin).send({ tracking_numbers: [tn], driver_id: 'D-002', task_type: 'delivery' });
    assert.equal(res.body.results[0].error, 'wrong_status');
  });

  test('6. transit desk: arrive at station, then line haul (batch API)', async () => {
    const skip = await api.post('/api/admin/transit').set('Authorization', T.admin).send({ tracking_numbers: [tn], action: 'linehaul' });
    assert.equal(skip.body.results[0].ok, false, 'cannot skip Sorting');
    for (const action of ['arrive', 'linehaul']) {
      const res = await api.post('/api/admin/transit').set('Authorization', T.admin).send({ tracking_numbers: [tn], action });
      assert.equal(res.body.results[0].ok, true, action);
    }
  });

  test('7. admin assigns delivery; Kowloon driver scans it out for delivery', async () => {
    await api.post('/api/admin/dispatch').set('Authorization', T.admin).send({ tracking_numbers: [tn], driver_id: 'D-002', task_type: 'delivery' });
    const task = await myTask('driverKln', 'delivery');
    const res = await api.post(`/api/driver/tasks/${task.task_id}/start-delivery`).set('Authorization', T.driverKln).send({ scanned: tn });
    assert.equal(res.body.status, 'out_for_delivery');
  });

  test('8. recipient sees it in the inbox and signs for it', async () => {
    const inbox = await api.get('/api/recipient/parcels').set('Authorization', T.recipient);
    assert.ok(inbox.body.parcels.some((p) => p.tracking_number === tn && p.status === 'out_for_delivery'));
    const res = await api.post(`/api/recipient/parcels/${tn}/sign`).set('Authorization', T.recipient);
    assert.equal(res.body.status, 'delivered');
    assert.equal(res.body.signed_by, 'Wong Suk Fun');
  });

  test('9. the TrackingLog holds all six stages in order', () => {
    const nodes = db.prepare('SELECT status_node FROM tracking_logs WHERE tracking_number = ? ORDER BY log_id').all(tn).map((r) => r.status_node);
    assert.deepEqual(nodes, ['pending_pickup', 'picked_up', 'sorting', 'line_haul', 'out_for_delivery', 'delivered']);
  });

  test('10. COD is "collected" and admin reconciliation marks it paid', async () => {
    const list = await api.get('/api/admin/settlements').set('Authorization', T.admin);
    const s = list.body.settlements.find((x) => x.tracking_number === tn);
    assert.equal(s.payment_status, 'collected');
    const res = await api.post(`/api/admin/settlements/${s.settlement_id}/reconcile`).set('Authorization', T.admin);
    assert.equal(res.body.payment_status, 'paid');
  });

  test('11. delivered parcels are locked – no more status changes', async () => {
    const res = await api.post('/api/admin/transit').set('Authorization', T.admin).send({ tracking_numbers: [tn], action: 'arrive' });
    assert.equal(res.body.results[0].ok, false);
    assert.equal(res.body.results[0].error, 'invalid_transition');
  });
});
