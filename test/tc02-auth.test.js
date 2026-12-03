// TC-02 Unit/API test – Authentication & role-based access control (NFR-01 Security)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers.js';

const { api, db, login } = setup();

describe('TC-02 Login and role-based access', () => {
  test('correct phone + password + role signs in and returns a token', async () => {
    const res = await api.post('/api/auth/login').send({ role: 'shipper', phone: '9123 4567', password: 'demo1234' });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.role, 'shipper');
    assert.equal(res.body.user.password_hash, undefined, 'hash must never be sent to the browser');
  });

  test('wrong password is rejected with 401', async () => {
    const res = await api.post('/api/auth/login').send({ role: 'shipper', phone: '91234567', password: 'wrongpass' });
    assert.equal(res.status, 401);
    assert.equal(res.body.token, undefined);
  });

  test('right password but wrong role is rejected with the same message', async () => {
    const wrongRole = await api.post('/api/auth/login').send({ role: 'admin', phone: '91234567', password: 'demo1234' });
    const wrongPw = await api.post('/api/auth/login').send({ role: 'shipper', phone: '91234567', password: 'nope123' });
    assert.equal(wrongRole.status, 401);
    assert.equal(wrongRole.body.message, wrongPw.body.message);
  });

  test('passwords are stored as bcrypt hashes, never in plain text', () => {
    const rows = db.prepare('SELECT password_hash FROM users').all();
    assert.ok(rows.length > 0);
    for (const r of rows) {
      assert.match(r.password_hash, /^\$2[aby]\$10\$/);
      assert.notEqual(r.password_hash, 'demo1234');
    }
  });

  test('invalid phone or short password returns field errors (400)', async () => {
    const res = await api.post('/api/auth/login').send({ role: 'shipper', phone: '1234', password: '123' });
    assert.equal(res.status, 400);
    assert.equal(res.body.fields.phone, 'invalid_phone');
    assert.equal(res.body.fields.password, 'too_short');
  });

  test('no token → 401 on protected endpoints', async () => {
    assert.equal((await api.get('/api/shipper/orders')).status, 401);
    assert.equal((await api.get('/api/admin/stats')).status, 401);
  });

  test('tampered token → 401', async () => {
    const token = await login('shipper');
    const res = await api.get('/api/shipper/orders').set('Authorization', `${token.slice(0, -2)}xx`);
    assert.equal(res.status, 401);
  });

  test('a driver cannot open the admin console (403)', async () => {
    const res = await api.get('/api/admin/stats').set('Authorization', await login('driverHk'));
    assert.equal(res.status, 403);
  });

  test('a shipper cannot open driver tasks (403)', async () => {
    const res = await api.get('/api/driver/tasks').set('Authorization', await login('shipper'));
    assert.equal(res.status, 403);
  });

  test('self-registration works for shipper but not for admin', async () => {
    const ok = await api.post('/api/auth/register').send({ role: 'shipper', name: 'New User', phone: '98887777', password: 'secret12' });
    assert.equal(ok.status, 201);
    const admin = await api.post('/api/auth/register').send({ role: 'admin', name: 'Hacker', phone: '98887776', password: 'secret12' });
    assert.equal(admin.status, 400);
    assert.equal(admin.body.fields.role, 'not_self_registerable');
  });

  test('registering the same phone twice for one role is refused (409)', async () => {
    const res = await api.post('/api/auth/register').send({ role: 'shipper', name: 'Dup', phone: '91234567', password: 'secret12' });
    assert.equal(res.status, 409);
  });
});
