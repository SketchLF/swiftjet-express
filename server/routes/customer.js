// Shipper and Recipient endpoints, plus the shared order detail view.
import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { createOrder, cancelOrder, listForShipper, listForRecipient, orderDetail } from '../services/orderService.js';
import { listAddresses, createAddress, updateAddress, deleteAddress, setDefault } from '../services/addressService.js';
import { createTicket, myTickets } from '../services/ticketService.js';
import { recipientSign } from '../services/taskService.js';

export default function customerRoutes(db) {
  const r = Router();
  const shipper = requireRole('shipper');
  const recipient = requireRole('recipient');

  // Any signed-in party of the shipment (shipper / recipient / assigned driver / admin).
  r.get('/orders/:tn', requireRole(), (req, res) => res.json(orderDetail(db, req.user, req.params.tn)));

  // Shipper
  r.get('/shipper/orders', shipper, (req, res) => res.json({ orders: listForShipper(db, req.user, req.query) }));
  r.post('/shipper/orders', shipper, (req, res) => res.status(201).json(createOrder(db, req.user, req.body || {})));
  r.post('/shipper/orders/:tn/cancel', shipper, (req, res) => res.json(cancelOrder(db, req.user, req.params.tn, { reason: req.body?.reason })));

  r.get('/addresses', shipper, (req, res) => res.json({ addresses: listAddresses(db, req.user.user_id) }));
  r.post('/addresses', shipper, (req, res) => res.status(201).json(createAddress(db, req.user.user_id, req.body || {})));
  r.put('/addresses/:id', shipper, (req, res) => res.json(updateAddress(db, req.user.user_id, req.params.id, req.body || {})));
  r.post('/addresses/:id/default', shipper, (req, res) => res.json({ addresses: setDefault(db, req.user.user_id, req.params.id) }));
  r.delete('/addresses/:id', shipper, (req, res) => {
    deleteAddress(db, req.user.user_id, req.params.id);
    res.status(204).end();
  });

  // Recipient
  r.get('/recipient/parcels', recipient, (req, res) => res.json({ parcels: listForRecipient(db, req.user) }));
  r.post('/recipient/parcels/:tn/sign', recipient, (req, res) => res.json(recipientSign(db, req.user, req.params.tn)));

  // Report Issue (shipper or recipient)
  r.get('/tickets/mine', requireRole('shipper', 'recipient'), (req, res) => res.json({ tickets: myTickets(db, req.user) }));
  r.post('/tickets', requireRole('shipper', 'recipient'), (req, res) => res.status(201).json(createTicket(db, req.user, req.body || {})));

  return r;
}
