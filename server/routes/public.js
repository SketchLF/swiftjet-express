import { Router } from 'express';
import { DISTRICTS, REGIONS, SERVICES, ITEM_TYPES, FREIGHT, TICKET_CATEGORIES } from '../config.js';
import { publicTrack } from '../services/orderService.js';
import { calculateFreight } from '../services/freight.js';
import { listStations } from '../services/stationService.js';
import { badRequest } from '../services/errors.js';

export default function publicRoutes(db) {
  const r = Router();

  // Reference data for forms (districts, services, rates).
  r.get('/meta', (_req, res) => {
    res.json({
      regions: REGIONS,
      districts: DISTRICTS,
      services: SERVICES,
      item_types: ITEM_TYPES,
      ticket_categories: TICKET_CATEGORIES,
      freight: FREIGHT,
      stations: listStations(db).map(({ station_id, station_code, station_name, station_name_zh, city, district }) => ({
        station_id, station_code, station_name, station_name_zh, city, district,
      })),
    });
  });

  // No-login tracking, one or many numbers: /api/track?q=SJ1,SJ2
  r.get('/track', (req, res) => {
    const started = performance.now();
    const results = publicTrack(db, req.query.q);
    res.set('Server-Timing', `db;dur=${(performance.now() - started).toFixed(1)}`);
    res.json({ results });
  });

  // Rate estimate (same engine the order uses).
  r.post('/quote', (req, res) => {
    const { service = 'standard', weight, sender_district, recipient_district, insured, declared_value } = req.body || {};
    const w = Number(weight);
    if (!SERVICES[service] || !Number.isFinite(w) || w <= 0 || w > FREIGHT.maxWeightKg) {
      throw badRequest('validation_failed', 'Enter a valid service and weight', { weight: 'invalid_weight' });
    }
    res.json(calculateFreight({ service, weight: w, senderDistrict: sender_district, recipientDistrict: recipient_district, insured, declaredValue: declared_value }));
  });

  return r;
}
