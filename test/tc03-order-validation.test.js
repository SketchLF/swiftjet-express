// TC-03 Unit/API test – Order creation and input validation (NFR-04 Usability)
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup, validOrder } from './helpers.js';

const { api, login } = setup();
let shipper;
before(async () => {
  shipper = await login('shipper');
});

describe('TC-03 Create shipment validation', () => {
  test('missing recipient address is blocked with a field error', async () => {
    const res = await api.post('/api/shipper/orders').set('Authorization', shipper).send(validOrder({ recipient_address: '' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.fields.recipient_address, 'required');
  });

  test('malformed phone "1234" is blocked', async () => {
    const res = await api.post('/api/shipper/orders').set('Authorization', shipper).send(validOrder({ recipient_phone: '1234' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.fields.recipient_phone, 'invalid_phone');
  });

  test('several problems are all reported at once', async () => {
    const res = await api
      .post('/api/shipper/orders')
      .set('Authorization', shipper)
      .send(validOrder({ sender_name: '', recipient_district: 'mars', weight: 0 }));
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.body.fields).sort(), ['recipient_district', 'sender_name', 'weight']);
  });

  test('weight over 30 kg is refused', async () => {
    const res = await api.post('/api/shipper/orders').set('Authorization', shipper).send(validOrder({ weight: 45 }));
    assert.equal(res.body.fields.weight, 'too_heavy');
  });

  test('boundary: exactly 30 kg is accepted, 30.1 kg is refused', async () => {
    const ok = await api.post('/api/shipper/orders').set('Authorization', shipper).send(validOrder({ weight: 30 }));
    assert.equal(ok.status, 201);
    const over = await api.post('/api/shipper/orders').set('Authorization', shipper).send(validOrder({ weight: 30.1 }));
    assert.equal(over.status, 400);
    assert.equal(over.body.fields.weight, 'too_heavy');
  });

  test('a valid order gets a unique SJ + 10-digit number, server-side freight and an open timeline', async () => {
    const res = await api
      .post('/api/shipper/orders')
      .set('Authorization', shipper)
      .send(validOrder({ recipient_phone: '+852 9223-4567', shipping_fee: 1 }));
    assert.equal(res.status, 201);
    const { order, quote } = res.body;
    assert.match(order.tracking_number, /^SJ\d{10}$/);
    assert.equal(order.status, 'pending_pickup');
    assert.equal(order.recipient_phone, '92234567', 'phone is normalised');
    assert.equal(order.shipping_fee, 75, 'client-sent shipping_fee is ignored; 60 + 25% cross-district = 75');
    assert.equal(quote.total, 75);
  });

  test('prepaid order creates a paid settlement (Process Payment <<include>>)', async () => {
    const res = await api.post('/api/shipper/orders').set('Authorization', shipper).send(validOrder());
    const detail = await api.get(`/api/orders/${res.body.order.tracking_number}`).set('Authorization', shipper);
    assert.equal(detail.body.settlement.payment_status, 'paid');
    assert.equal(detail.body.settlement.amount, 75);
  });

  test('malformed JSON body returns 400, not a crash', async () => {
    const res = await api.post('/api/shipper/orders').set('Authorization', shipper).set('Content-Type', 'application/json').send('{"oops":');
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'bad_json');
  });
});
