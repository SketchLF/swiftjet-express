import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { adminList, cancelOrder } from '../services/orderService.js';
import { dispatch, listDrivers, batchTransit, resolveException, markReturned } from '../services/taskService.js';
import { listTickets, updateTicket } from '../services/ticketService.js';
import { listSettlements, settlementSummary, driverPayouts, reconcile } from '../services/settlementService.js';
import { listStations, createStation, updateStation } from '../services/stationService.js';
import { dashboardStats, createDriver, setDriverStatus } from '../services/adminService.js';

const CSV_COLUMNS = [
  'tracking_number', 'status', 'service', 'item_type', 'weight', 'shipping_fee', 'payment_method', 'payment_channel',
  'sender_name', 'sender_district', 'recipient_name', 'recipient_district', 'pickup_driver_name', 'delivery_driver_name', 'created_at',
];
const csvCell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Quote everything and neutralise spreadsheet formulas (CSV injection).
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export default function adminRoutes(db) {
  const r = Router();
  r.use(requireRole('admin'));

  r.get('/stats', (_req, res) => res.json(dashboardStats(db)));

  r.get('/orders', (req, res) => res.json({ orders: adminList(db, req.query) }));
  r.get('/orders.csv', (req, res) => {
    const rows = adminList(db, req.query);
    const csv = [CSV_COLUMNS.join(','), ...rows.map((o) => CSV_COLUMNS.map((c) => csvCell(o[c])).join(','))].join('\r\n');
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="swiftjet-orders.csv"');
    res.send(`﻿${csv}`);
  });
  r.post('/orders/:tn/cancel', (req, res) => res.json(cancelOrder(db, req.user, req.params.tn, { reason: req.body?.reason || 'Cancelled by operations' })));
  r.post('/orders/:tn/exception', (req, res) => res.json(resolveException(db, req.user, req.params.tn, req.body || {})));
  r.post('/orders/:tn/returned', (req, res) => res.json(markReturned(db, req.user, req.params.tn)));

  r.get('/drivers', (_req, res) => res.json({ drivers: listDrivers(db) }));
  r.post('/drivers', (req, res) => res.status(201).json(createDriver(db, req.body || {})));
  r.post('/drivers/:id/status', (req, res) => res.json(setDriverStatus(db, req.params.id, req.body?.status)));

  r.post('/dispatch', (req, res) =>
    res.json({
      results: dispatch(db, req.user, {
        trackingNumbers: req.body?.tracking_numbers || [],
        driverId: req.body?.driver_id,
        taskType: req.body?.task_type,
      }),
    }),
  );
  r.post('/transit', (req, res) =>
    res.json({ results: batchTransit(db, req.user, { trackingNumbers: req.body?.tracking_numbers || [], action: req.body?.action }) }),
  );

  r.get('/tickets', (req, res) => res.json({ tickets: listTickets(db, req.query) }));
  r.patch('/tickets/:id', (req, res) => res.json(updateTicket(db, req.user, req.params.id, req.body || {})));

  r.get('/settlements', (req, res) =>
    res.json({ settlements: listSettlements(db, req.query), summary: settlementSummary(db), payouts: driverPayouts(db) }),
  );
  r.post('/settlements/:id/reconcile', (req, res) => res.json(reconcile(db, req.params.id)));

  r.get('/stations', (_req, res) => res.json({ stations: listStations(db) }));
  r.post('/stations', (req, res) => res.status(201).json(createStation(db, req.body || {})));
  r.put('/stations/:id', (req, res) => res.json(updateStation(db, req.params.id, req.body || {})));

  return r;
}
