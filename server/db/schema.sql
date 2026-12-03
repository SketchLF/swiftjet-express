-- SwiftJet Express relational schema.
-- Mirrors the 9-entity ERD: USER, ADDRESS, ORDER, DRIVER, DRIVERTASK,
-- STATION, TRACKINGLOG, TICKET, SETTLEMENT.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  user_id        TEXT PRIMARY KEY,
  role           TEXT NOT NULL CHECK (role IN ('shipper', 'recipient', 'driver', 'admin')),
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL,
  password_hash  TEXT NOT NULL,
  created_at     TEXT NOT NULL,
  UNIQUE (phone, role)
);

CREATE TABLE IF NOT EXISTS addresses (
  address_id      TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  contact_name    TEXT NOT NULL,
  phone           TEXT NOT NULL,
  city            TEXT NOT NULL,
  district        TEXT NOT NULL,
  detail_address  TEXT NOT NULL,
  is_default      INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  tag             TEXT,
  created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stations (
  station_id       TEXT PRIMARY KEY,
  station_code     TEXT NOT NULL UNIQUE,
  station_name     TEXT NOT NULL,
  station_name_zh  TEXT,
  city             TEXT NOT NULL,
  district         TEXT NOT NULL,
  manager_name     TEXT,
  contact_phone    TEXT
);

CREATE TABLE IF NOT EXISTS drivers (
  driver_id       TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL UNIQUE REFERENCES users(user_id),
  name            TEXT NOT NULL,
  phone           TEXT NOT NULL,
  area            TEXT NOT NULL,
  vehicle         TEXT,
  status          TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'off_duty')),
  daily_capacity  INTEGER NOT NULL DEFAULT 20 CHECK (daily_capacity > 0)
);

CREATE TABLE IF NOT EXISTS orders (
  tracking_number     TEXT PRIMARY KEY,
  owner_id            TEXT NOT NULL REFERENCES users(user_id),
  status              TEXT NOT NULL CHECK (status IN (
                        'pending_pickup', 'picked_up', 'sorting', 'line_haul', 'out_for_delivery',
                        'delivered', 'delivery_exception', 'returning', 'returned', 'cancelled')),
  previous_status     TEXT,
  service             TEXT NOT NULL,
  item_type           TEXT NOT NULL,
  sender_name         TEXT NOT NULL,
  sender_phone        TEXT NOT NULL,
  sender_city         TEXT NOT NULL,
  sender_district     TEXT NOT NULL,
  sender_address      TEXT NOT NULL,
  recipient_name      TEXT NOT NULL,
  recipient_phone     TEXT NOT NULL,
  recipient_city      TEXT NOT NULL,
  recipient_district  TEXT NOT NULL,
  recipient_address   TEXT NOT NULL,
  weight              REAL NOT NULL CHECK (weight > 0),
  dimensions          TEXT,
  declared_value      REAL NOT NULL DEFAULT 0,
  insured             INTEGER NOT NULL DEFAULT 0 CHECK (insured IN (0, 1)),
  payment_method      TEXT NOT NULL CHECK (payment_method IN ('prepaid', 'cod')),
  shipping_fee        REAL NOT NULL,
  pickup_driver       TEXT REFERENCES drivers(driver_id),
  delivery_driver     TEXT REFERENCES drivers(driver_id),
  station             TEXT REFERENCES stations(station_id),
  origin_station      TEXT REFERENCES stations(station_id),
  dest_station        TEXT REFERENCES stations(station_id),
  estimated_delivery  TEXT,
  signed_by           TEXT,
  proof_note          TEXT,
  delivered_at        TEXT,
  cancel_reason       TEXT,
  exception_reason    TEXT,
  remark              TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS driver_tasks (
  task_id          TEXT PRIMARY KEY,
  tracking_number  TEXT NOT NULL REFERENCES orders(tracking_number),
  driver_id        TEXT NOT NULL REFERENCES drivers(driver_id),
  task_type        TEXT NOT NULL CHECK (task_type IN ('pickup', 'delivery')),
  task_status      TEXT NOT NULL CHECK (task_status IN ('assigned', 'completed', 'failed', 'cancelled')),
  assigned_by      TEXT REFERENCES users(user_id),
  assigned_at      TEXT NOT NULL,
  completed_at     TEXT,
  note             TEXT
);

CREATE TABLE IF NOT EXISTS tracking_logs (
  log_id           INTEGER PRIMARY KEY AUTOINCREMENT,
  tracking_number  TEXT NOT NULL REFERENCES orders(tracking_number),
  status_node      TEXT NOT NULL,
  location         TEXT NOT NULL,
  location_zh      TEXT,
  description      TEXT,
  operator_id      TEXT REFERENCES users(user_id),
  timestamp        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tickets (
  ticket_id        TEXT PRIMARY KEY,
  tracking_number  TEXT NOT NULL REFERENCES orders(tracking_number),
  category         TEXT NOT NULL CHECK (category IN ('damaged', 'delayed', 'lost', 'wrong_address', 'other')),
  description      TEXT NOT NULL,
  images           TEXT,
  reporter_id      TEXT REFERENCES users(user_id),
  reporter_name    TEXT NOT NULL,
  reporter_phone   TEXT NOT NULL,
  reporter_role    TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  resolution       TEXT,
  handled_by       TEXT REFERENCES users(user_id),
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settlements (
  settlement_id    TEXT PRIMARY KEY,
  tracking_number  TEXT NOT NULL UNIQUE REFERENCES orders(tracking_number),
  payer_id         TEXT NOT NULL REFERENCES users(user_id),
  amount           REAL NOT NULL,
  payment_status   TEXT NOT NULL CHECK (payment_status IN ('unpaid', 'paid', 'collected', 'refunded', 'void')),
  payment_method   TEXT NOT NULL,
  transaction_id   TEXT,
  created_at       TEXT NOT NULL,
  settled_at       TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_owner ON orders(owner_id);
CREATE INDEX IF NOT EXISTS idx_orders_recipient_phone ON orders(recipient_phone);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_logs_tracking ON tracking_logs(tracking_number);
CREATE INDEX IF NOT EXISTS idx_tasks_driver ON driver_tasks(driver_id, task_status);
CREATE INDEX IF NOT EXISTS idx_tasks_tracking ON driver_tasks(tracking_number);
CREATE INDEX IF NOT EXISTS idx_tickets_tracking ON tickets(tracking_number);
CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(user_id);
