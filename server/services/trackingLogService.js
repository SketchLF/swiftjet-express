// TrackingLog Service – every status change is written here (NFR-06 Traceability).
// Logs are append-only: there is no update or delete function on purpose.

export function addLog(db, { trackingNumber, statusNode, location, locationZh = null, description = null, operatorId = null, timestamp }) {
  db.prepare(
    `INSERT INTO tracking_logs (tracking_number, status_node, location, location_zh, description, operator_id, timestamp)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(trackingNumber, statusNode, location, locationZh, description, operatorId, timestamp);
}

export function logsFor(db, trackingNumber) {
  return db
    .prepare('SELECT * FROM tracking_logs WHERE tracking_number = ? ORDER BY timestamp ASC, log_id ASC')
    .all(trackingNumber);
}
