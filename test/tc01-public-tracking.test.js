// TC-01 Unit/API test – Public tracking (NFR-02 Privacy, NFR-03 Performance, NFR-05 Reliability)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const { api } = setup();

describe('TC-01 Public tracking (no sign-in)', () => {
  test('valid number returns status, districts and timeline', async () => {
    const res = await api.get('/api/track').query({ q: 'SJ3990135055' });
    assert.equal(res.status, 200);
    const [r] = res.body.results;
    assert.equal(r.result, 'found');
    assert.equal(r.parcel.status, 'picked_up');
    assert.equal(r.parcel.from.district, 'eastern');
    assert.equal(r.parcel.to.district, 'sha_tin');
    assert.deepEqual(r.parcel.timeline.map((l) => l.status_node), ['pending_pickup', 'picked_up']);
  });

  test('lower-case input is accepted', async () => {
    const res = await api.get('/api/track').query({ q: 'sj3990135055' });
    assert.equal(res.body.results[0].result, 'found');
  });

  for (const bad of ['SL38475@94a', 'SJ123', '<script>alert(1)</script>', "SJ1' OR '1'='1"]) {
    test(`malformed input "${bad}" returns "invalid" without crashing`, async () => {
      const res = await api.get('/api/track').query({ q: bad });
      assert.equal(res.status, 200);
      assert.ok(res.body.results.every((r) => r.result === 'invalid'));
    });
  }

  test('well-formed but unknown number returns "not_found"', async () => {
    const res = await api.get('/api/track').query({ q: 'SJ0000000000' });
    assert.equal(res.status, 200);
    assert.equal(res.body.results[0].result, 'not_found');
  });

  test('empty query returns an empty list, not an error', async () => {
    const res = await api.get('/api/track').query({ q: '' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.results, []);
  });

  test('batch lookup: several numbers separated by commas, spaces or new lines', async () => {
    const res = await api.get('/api/track').query({ q: 'SJ8823449102, SJ3990135055\nSJ0000000000 bad' });
    assert.deepEqual(res.body.results.map((r) => r.result), ['found', 'found', 'not_found', 'invalid']);
  });

  test('boundary: exactly 20 numbers is accepted', async () => {
    const q = Array.from({ length: 20 }, (_, i) => `SJ${String(i).padStart(10, '0')}`).join(',');
    const res = await api.get('/api/track').query({ q });
    assert.equal(res.status, 200);
    assert.equal(res.body.results.length, 20);
  });

  test('more than 20 numbers is rejected with a clear message', async () => {
    const q = Array.from({ length: 21 }, (_, i) => `SJ${String(i).padStart(10, '0')}`).join(',');
    const res = await api.get('/api/track').query({ q });
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'too_many');
  });

  test('NFR-02: public result never contains names, phone numbers or street addresses', async () => {
    const res = await api.get('/api/track').query({ q: 'SJ8823449102' });
    const body = JSON.stringify(res.body);
    for (const secret of ['Wong Suk Fun', 'Chan Tai Man', '92234567', '91234567', 'Jaffe Road', 'Mody Road', 'Flat B']) {
      assert.ok(!body.includes(secret), `public tracking leaked "${secret}"`);
    }
  });

  test('NFR-03: tracking answers within 2 seconds', async () => {
    const t = performance.now();
    const res = await api.get('/api/track').query({ q: 'SJ8823449102,SJ3990135055,SJ7731025584' });
    const ms = performance.now() - t;
    assert.equal(res.status, 200);
    assert.ok(ms < 2000, `took ${ms.toFixed(0)} ms`);
  });

  test('delivered parcel shows delivery time and no estimated delivery', async () => {
    const res = await api.get('/api/track').query({ q: 'SJ8823449102' });
    const p = res.body.results[0].parcel;
    assert.equal(p.status, 'delivered');
    assert.equal(p.estimated_delivery, null);
    assert.ok(p.delivered_at);
  });
});
