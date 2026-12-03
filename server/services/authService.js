// Auth Service – registration, login, password hashing and tokens (NFR-01 Security & RBAC).
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ROLES, SELF_REGISTER_ROLES } from '../config.js';
import { AppError, badRequest, conflict } from './errors.js';
import { normalizePhone, isValidHkPhone, text } from './validation.js';
import { newId, nowIso } from './util.js';

const SECRET = process.env.JWT_SECRET || 'swiftjet-dev-secret-change-me';
const TOKEN_TTL = '8h';
const BCRYPT_ROUNDS = 10;

export const hashPassword = (plain) => bcrypt.hashSync(plain, BCRYPT_ROUNDS);

export function publicUser(user, db) {
  if (!user) return null;
  const out = { user_id: user.user_id, role: user.role, name: user.name, phone: user.phone };
  if (user.role === 'driver' && db) {
    const d = db.prepare('SELECT driver_id, area, vehicle FROM drivers WHERE user_id = ?').get(user.user_id);
    if (d) Object.assign(out, d);
  }
  return out;
}

export function createUser(db, { role, name, phone, password }, { now = nowIso(), userId } = {}) {
  const user = {
    user_id: userId || newId('U'),
    role,
    name: text(name),
    phone: normalizePhone(phone),
    password_hash: hashPassword(password),
    created_at: now,
  };
  db.prepare(
    'INSERT INTO users (user_id, role, name, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(user.user_id, user.role, user.name, user.phone, user.password_hash, user.created_at);
  return user;
}

function validateCredentials({ role, phone, password }) {
  const errors = {};
  if (!ROLES.includes(role)) errors.role = 'invalid';
  const p = normalizePhone(phone);
  if (!p) errors.phone = 'required';
  else if (!isValidHkPhone(p)) errors.phone = 'invalid_phone';
  if (!password) errors.password = 'required';
  else if (String(password).length < 6) errors.password = 'too_short';
  return { errors, phone: p };
}

export function register(db, input = {}) {
  const { errors, phone } = validateCredentials(input);
  if (!text(input.name)) errors.name = 'required';
  if (input.role && !SELF_REGISTER_ROLES.includes(input.role)) errors.role = 'not_self_registerable';
  if (Object.keys(errors).length) throw badRequest('validation_failed', 'Please correct the highlighted fields', errors);
  const exists = db.prepare('SELECT 1 FROM users WHERE phone = ? AND role = ?').get(phone, input.role);
  if (exists) throw conflict('phone_taken', 'An account with this phone number already exists for this role');
  const user = createUser(db, { ...input, phone });
  return issueSession(user, db);
}

export function login(db, input = {}) {
  const { errors, phone } = validateCredentials(input);
  if (Object.keys(errors).length) throw badRequest('validation_failed', 'Please correct the highlighted fields', errors);
  const user = db.prepare('SELECT * FROM users WHERE phone = ? AND role = ?').get(phone, input.role);
  // Same message for "no such user" and "wrong password" so attackers cannot probe accounts.
  if (!user || !bcrypt.compareSync(String(input.password), user.password_hash)) {
    throw new AppError(401, 'invalid_credentials', 'Phone number, role or password is incorrect');
  }
  return issueSession(user, db);
}

export function issueSession(user, db) {
  const token = jwt.sign({ sub: user.user_id, role: user.role }, SECRET, { expiresIn: TOKEN_TTL });
  return { token, user: publicUser(user, db) };
}

/** Returns the user for a bearer token, or null when the token is missing/invalid/expired. */
export function userFromToken(db, token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, SECRET);
    const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(payload.sub);
    if (!user || user.role !== payload.role) return null;
    return user;
  } catch {
    return null;
  }
}
