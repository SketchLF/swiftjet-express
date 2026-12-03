// TC-04 Component test – Address book: only one default address
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const { api, db, login } = setup();
let shipper;
before(async () => {
  shipper = await login('shipper');
});

const defaults = () => db.prepare("SELECT address_id FROM addresses WHERE user_id = 'U-SHIP1' AND is_default = 1").all();

describe('TC-04 Address book default', () => {
  test('seeded data starts with exactly one default (Home)', () => {
    assert.equal(defaults().length, 1);
  });

  test('setting address B as default clears address A', async () => {
    const list = (await api.get('/api/addresses').set('Authorization', shipper)).body.addresses;
    const a = list.find((x) => x.is_default);
    const b = list.find((x) => !x.is_default);
    const res = await api.post(`/api/addresses/${b.address_id}/default`).set('Authorization', shipper);
    assert.equal(res.status, 200);
    const after = db.prepare('SELECT address_id, is_default FROM addresses WHERE address_id IN (?, ?)').all(a.address_id, b.address_id);
    assert.equal(after.find((x) => x.address_id === b.address_id).is_default, 1);
    assert.equal(after.find((x) => x.address_id === a.address_id).is_default, 0);
    assert.equal(defaults().length, 1);
  });

  test('creating a new address with is_default moves the default to it', async () => {
    const res = await api
      .post('/api/addresses')
      .set('Authorization', shipper)
      .send({ contact_name: 'Warehouse', phone: '23456789', district: 'kwai_tsing', detail_address: 'Unit 3, 1 Container Port Road', is_default: true });
    assert.equal(res.status, 201);
    assert.equal(res.body.is_default, true);
    assert.deepEqual(defaults().map((d) => d.address_id), [res.body.address_id]);
  });

  test('deleting the default promotes another address', async () => {
    const [d] = defaults();
    await api.delete(`/api/addresses/${d.address_id}`).set('Authorization', shipper).expect(204);
    assert.equal(defaults().length, 1);
  });

  test('another shipper cannot change my address (404)', async () => {
    const other = await login('shipper2');
    const [d] = defaults();
    const res = await api.post(`/api/addresses/${d.address_id}/default`).set('Authorization', other);
    assert.equal(res.status, 404);
  });

  test('invalid address fields are rejected', async () => {
    const res = await api.post('/api/addresses').set('Authorization', shipper).send({ contact_name: '', phone: '12', district: 'x', detail_address: '' });
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.body.fields).sort(), ['contact_name', 'detail_address', 'district', 'phone']);
  });
});
