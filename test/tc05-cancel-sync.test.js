// TC-05 Integration test – Shipper cancels before pickup; every role sees the same result.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const { api, db, login } = setup();
let shipper, recipient, admin, driverKln;
before(async () => {
  [shipper, recipient, admin, driverKln] = await Promise.all([login('shipper'), login('recipient'), login('admin'), login('driverKln')]);
});

describe('TC-05 Cancel order – cross-role sync', () => {
  test('cancel SJ9810594420 (pending pickup) succeeds', async () => {
    const res = await api.post('/api/shipper/orders/SJ9810594420/cancel').set('Authorization', shipper).send({ reason: 'No longer needed' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'cancelled');
  });

  test('admin records show the cancellation', async () => {
    const res = await api.get('/api/admin/orders').query({ q: 'SJ9810594420' }).set('Authorization', admin);
    assert.equal(res.body.orders[0].status, 'cancelled');
  });

  test('recipient inbox no longer lists the cancelled parcel', async () => {
    const res = await api.get('/api/recipient/parcels').set('Authorization', recipient);
    assert.ok(!res.body.parcels.some((p) => p.tracking_number === 'SJ9810594420'));
  });

  test('public tracking shows Cancelled', async () => {
    const res = await api.get('/api/track').query({ q: 'SJ9810594420' });
    assert.equal(res.body.results[0].parcel.status, 'cancelled');
  });

  test('prepaid fee is refunded in Settlement and a TrackingLog entry is written', () => {
    assert.equal(db.prepare("SELECT payment_status FROM settlements WHERE tracking_number = 'SJ9810594420'").get().payment_status, 'refunded');
    const last = db.prepare("SELECT status_node FROM tracking_logs WHERE tracking_number = 'SJ9810594420' ORDER BY log_id DESC").get();
    assert.equal(last.status_node, 'cancelled');
  });

  test('cancelling an order with an assigned pickup also cancels the driver task', async () => {
    const owner2 = await login('shipper2');
    await api.post('/api/shipper/orders/SJ5520184736/cancel').set('Authorization', owner2).expect(200);
    const tasks = await api.get('/api/driver/tasks').set('Authorization', driverKln);
    assert.ok(!tasks.body.tasks.some((t) => t.tracking_number === 'SJ5520184736'));
    assert.equal(db.prepare("SELECT payment_status FROM settlements WHERE tracking_number = 'SJ5520184736'").get().payment_status, 'void');
  });

  test('cannot cancel after pickup (409)', async () => {
    const res = await api.post('/api/shipper/orders/SJ3990135055/cancel').set('Authorization', shipper);
    assert.equal(res.status, 409);
    assert.equal(res.body.error, 'cannot_cancel');
  });

  test("cannot cancel someone else's shipment (403)", async () => {
    const res = await api.post('/api/shipper/orders/SJ6604172290/cancel').set('Authorization', shipper);
    assert.equal(res.status, 403);
  });
});
