// TC-07 Unit test – Dynamic freight engine and delivery estimate
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calculateFreight, estimateDelivery } from '../server/services/freight.js';

const q = (o) => calculateFreight({ service: 'standard', weight: 1, senderDistrict: 'wan_chai', recipientDistrict: 'wan_chai', ...o });

describe('TC-07 Freight calculator', () => {
  test('same district, 1 kg standard = base HK$60', () => assert.equal(q().total, 60));
  test('cross district adds 25% → HK$75', () => {
    const r = q({ recipientDistrict: 'yau_tsim_mong' });
    assert.equal(r.surcharge, 15);
    assert.equal(r.total, 75);
  });
  test('exactly 2 kg has no weight charge', () => assert.equal(q({ weight: 2 }).extraKg, 0));
  test('3.2 kg = 2 started extra kg (+HK$20), no floating-point error', () => {
    const r = q({ weight: 3.2 });
    assert.equal(r.extraKg, 2);
    assert.equal(r.total, 80);
  });
  test('2.5 kg cross district = (60 + 10) × 1.25 → HK$88', () => assert.equal(q({ weight: 2.5, recipientDistrict: 'yau_tsim_mong' }).total, 88));
  test('same-day and cold-chain base fares', () => {
    assert.equal(q({ service: 'same_day' }).total, 90);
    assert.equal(q({ service: 'cold_chain' }).total, 120);
  });
  test('insurance is 1% of declared value, minimum HK$5', () => {
    assert.equal(q({ insured: true, declaredValue: 2000 }).insurance, 20);
    assert.equal(q({ insured: true, declaredValue: 100 }).insurance, 5);
    assert.equal(q({ insured: false, declaredValue: 2000 }).insurance, 0);
  });
  test('unknown service throws', () => assert.throws(() => q({ service: 'rocket' })));

  test('ETA uses Hong Kong time (UTC+8)', () => {
    // 10:00 HKT = 02:00 UTC
    assert.equal(estimateDelivery('standard', '2026-12-03T02:00:00.000Z'), '2026-12-04T10:00:00.000Z'); // tomorrow 18:00 HKT
    assert.equal(estimateDelivery('same_day', '2026-12-03T02:00:00.000Z'), '2026-12-03T13:00:00.000Z'); // today 21:00 HKT
    assert.equal(estimateDelivery('same_day', '2026-12-03T08:00:00.000Z'), '2026-12-04T04:00:00.000Z'); // 16:00 HKT → tomorrow 12:00
  });
});
