import { Router } from 'express';
import { register, login, publicUser } from '../services/authService.js';
import { requireRole } from '../middleware/auth.js';

export default function authRoutes(db) {
  const r = Router();
  r.post('/register', (req, res) => res.status(201).json(register(db, req.body)));
  r.post('/login', (req, res) => res.json(login(db, req.body)));
  r.get('/me', requireRole(), (req, res) => res.json({ user: publicUser(req.user, db) }));
  return r;
}
