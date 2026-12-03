import { userFromToken } from '../services/authService.js';
import { unauthorized, forbidden } from '../services/errors.js';

/** Reads the Bearer token (if any) and puts the user on req.user. */
export const attachUser = (db) => (req, _res, next) => {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  req.user = userFromToken(db, token);
  next();
};

/** Role-based access control: requireRole('admin'), requireRole('shipper', 'recipient'), or requireRole() for any signed-in user. */
export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (roles.length && !roles.includes(req.user.role)) return next(forbidden());
  next();
};
