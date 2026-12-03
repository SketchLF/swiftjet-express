import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { tasksForDriver, confirmPickup, startDelivery, completeDelivery, reportException } from '../services/taskService.js';

export default function driverRoutes(db) {
  const r = Router();
  r.use(requireRole('driver'));
  r.get('/tasks', (req, res) => res.json(tasksForDriver(db, req.user, { scope: req.query.scope })));
  r.post('/tasks/:id/pickup', (req, res) => res.json(confirmPickup(db, req.user, req.params.id, req.body || {})));
  r.post('/tasks/:id/start-delivery', (req, res) => res.json(startDelivery(db, req.user, req.params.id, req.body || {})));
  r.post('/tasks/:id/deliver', (req, res) => res.json(completeDelivery(db, req.user, req.params.id, req.body || {})));
  r.post('/tasks/:id/exception', (req, res) => res.json(reportException(db, req.user, req.params.id, req.body || {})));
  return r;
}
