import request from 'supertest';
import { openDatabase } from '../server/db/database.js';
import { seed, DEMO_ACCOUNTS, DEMO_PASSWORD } from '../server/db/seed.js';
import { createApp } from '../server/app.js';

/** A fresh app + in-memory database with the demo data, for each test file. */
export function setup() {
  const db = openDatabase(':memory:');
  seed(db);
  const app = createApp(db, { serveClient: false });
  const api = request(app);

  async function login(key) {
    const acc = DEMO_ACCOUNTS[key];
    const res = await api.post('/api/auth/login').send({ role: acc.role, phone: acc.phone, password: DEMO_PASSWORD });
    if (res.status !== 200) throw new Error(`login ${key} failed: ${res.status} ${JSON.stringify(res.body)}`);
    return `Bearer ${res.body.token}`;
  }

  return { db, app, api, login };
}

export const validOrder = (overrides = {}) => ({
  service: 'standard',
  item_type: 'parcel',
  payment_method: 'prepaid',
  sender_name: 'Chan Tai Man',
  sender_phone: '91234567',
  sender_district: 'wan_chai',
  sender_address: 'Flat B, 18/F, 100 Jaffe Road',
  recipient_name: 'Wong Suk Fun',
  recipient_phone: '92234567',
  recipient_district: 'yau_tsim_mong',
  recipient_address: 'Room 1203, 58 Mody Road',
  weight: 2,
  ...overrides,
});
