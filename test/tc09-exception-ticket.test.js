// TC-09 Integration test – Delivery exception, return flow, and support tickets.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const { api, db, login } = setup();
const T = {};
before(async () => {
  for (const k of ['shipper', 'recipient', 'recipient2', 'admin', 'driverKln', 'driverHk']) T[k] = await login(k);
});

describe('TC-09 Exceptions and tickets', () => {
  test('driver reports an exception on an out-for-delivery parcel (reason required)', async () => {
    const tasks = (await api.get('/api/driver/tasks').set('Authorization', T.driverKln)).body.tasks;
    const task = tasks.find((t) => t.tracking_number === 'SJ4418820037');
    const noReason = await api.post(`/api/driver/tasks/${task.task_id}/exception`).set('Authorization', T.driverKln).send({});
    assert.equal(noReason.status, 400);
    const res = await api.post(`/api/driver/tasks/${task.task_id}/exception`).set('Authorization', T.driverKln).send({ reason: 'Building locked' });
    assert.equal(res.body.status, 'delivery_exception');
    assert.equal(res.body.previous_status, 'out_for_delivery');
  });

  test('admin resumes it → back to Out for Delivery with a new re-delivery task', async () => {
    const res = await api.post('/api/admin/orders/SJ4418820037/exception').set('Authorization', T.admin).send({ action: 'resume' });
    assert.equal(res.body.status, 'out_for_delivery');
    const tasks = (await api.get('/api/driver/tasks').set('Authorization', T.driverKln)).body.tasks;
    assert.ok(tasks.some((t) => t.tracking_number === 'SJ4418820037' && t.note === 'Re-delivery'));
  });

  test('admin approves a return → Returning → Returned', async () => {
    const r1 = await api.post('/api/admin/orders/SJ3345098812/exception').set('Authorization', T.admin).send({ action: 'return' });
    assert.equal(r1.body.status, 'returning');
    const r2 = await api.post('/api/admin/orders/SJ3345098812/returned').set('Authorization', T.admin);
    assert.equal(r2.body.status, 'returned');
  });

  test('a failed pickup keeps the order in Pending Pickup for re-dispatch', async () => {
    await api.post('/api/admin/dispatch').set('Authorization', T.admin).send({ tracking_numbers: ['SJ9810594420'], driver_id: 'D-001', task_type: 'pickup' });
    const task = (await api.get('/api/driver/tasks').set('Authorization', T.driverHk)).body.tasks.find((t) => t.tracking_number === 'SJ9810594420');
    const res = await api.post(`/api/driver/tasks/${task.task_id}/exception`).set('Authorization', T.driverHk).send({ reason: 'Shop closed' });
    assert.equal(res.body.status, 'pending_pickup');
    assert.equal(res.body.pickup_driver, null);
  });

  test('recipient reports an issue on their own parcel', async () => {
    const res = await api.post('/api/tickets').set('Authorization', T.recipient).send({ tracking_number: 'SJ8823449102', category: 'damaged', description: 'Box was dented on one side.' });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'open');
    assert.equal(res.body.reporter_role, 'recipient');
  });

  test("recipient cannot report on someone else's parcel (403)", async () => {
    const res = await api.post('/api/tickets').set('Authorization', T.recipient2).send({ tracking_number: 'SJ8823449102', category: 'other', description: 'Not my parcel at all' });
    assert.equal(res.status, 403);
  });

  test('admin cannot resolve without writing a resolution; with one it resolves', async () => {
    const bad = await api.patch('/api/admin/tickets/TK-1001').set('Authorization', T.admin).send({ status: 'resolved', resolution: '' });
    assert.equal(bad.status, 400);
    const ok = await api.patch('/api/admin/tickets/TK-1001').set('Authorization', T.admin).send({ status: 'resolved', resolution: 'Re-delivery booked for tomorrow 7 pm.' });
    assert.equal(ok.body.status, 'resolved');
    assert.equal(db.prepare("SELECT handled_by FROM tickets WHERE ticket_id = 'TK-1001'").get().handled_by, 'U-ADM1');
  });
});
