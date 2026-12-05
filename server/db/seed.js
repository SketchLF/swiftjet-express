// Demo data. Every order is created and moved through the REAL services
// (createOrder → dispatch → scans → transitions), so timelines, stations,
// settlements and tasks are always consistent with the state diagram.
//
//   npm run seed      → wipe data/swiftjet.db and reload this demo data
import { existsSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { openDatabase, DEFAULT_DB_FILE } from './database.js';
import { createUser } from '../services/authService.js';
import { createStation } from '../services/stationService.js';
import { createAddress } from '../services/addressService.js';
import { createOrder, cancelOrder, transition } from '../services/orderService.js';
import { dispatch, confirmPickup, startDelivery, completeDelivery, reportException, resolveException } from '../services/taskService.js';
import { createTicket, updateTicket } from '../services/ticketService.js';

export const DEMO_PASSWORD = 'demo1234';

export const DEMO_ACCOUNTS = {
  shipper: { user_id: 'U-SHIP1', role: 'shipper', name: 'Chan Tai Man', phone: '91234567' },
  shipper2: { user_id: 'U-SHIP2', role: 'shipper', name: 'Golden Gadget Store', phone: '61234567' },
  recipient: { user_id: 'U-RECV1', role: 'recipient', name: 'Wong Suk Fun', phone: '92234567' },
  recipient2: { user_id: 'U-RECV2', role: 'recipient', name: 'Cheung Ka Yan', phone: '93334444' },
  driverHk: { user_id: 'U-DRV1', role: 'driver', name: 'Lee Mei Wai', phone: '95550001' },
  driverKln: { user_id: 'U-DRV2', role: 'driver', name: 'Ho Chi Keung', phone: '95550002' },
  driverNt: { user_id: 'U-DRV3', role: 'driver', name: 'Aria Lam', phone: '95550003' },
  admin: { user_id: 'U-ADM1', role: 'admin', name: 'Operations Admin', phone: '90000001' },
};

const DRIVERS = [
  { driver_id: 'D-001', user: 'driverHk', area: 'hk_island', vehicle: 'Van · HK 4821', daily_capacity: 25 },
  { driver_id: 'D-002', user: 'driverKln', area: 'kowloon', vehicle: 'Van · KL 7310', daily_capacity: 25 },
  { driver_id: 'D-003', user: 'driverNt', area: 'new_territories', vehicle: 'Light goods · NT 5562', daily_capacity: 20 },
];

const STATIONS = [
  ['ST-WCH', 'WCH', 'Wan Chai Service Centre', '灣仔服務中心', 'wan_chai', 'Mr. Tam', '28010001'],
  ['ST-KBY', 'KBY', 'Kowloon Bay Sorting Hub', '九龍灣分揀中心', 'kwun_tong', 'Ms. Yip', '27500002'],
  ['ST-TST', 'TST', 'Tsim Sha Tsui Service Centre', '尖沙咀服務中心', 'yau_tsim_mong', 'Mr. Chow', '23660003'],
  ['ST-KWC', 'KWC', 'Kwai Chung Service Centre', '葵涌服務中心', 'kwai_tsing', 'Ms. Lo', '24200004'],
  ['ST-STN', 'STN', 'Sha Tin Service Centre', '沙田服務中心', 'sha_tin', 'Mr. Kwok', '26900005'],
  ['ST-YLN', 'YLN', 'Yuen Long Service Centre', '元朗服務中心', 'yuen_long', 'Ms. Fung', '24700006'],
];

const party = (prefix, { name, phone, district, address }) => ({
  [`${prefix}_name`]: name,
  [`${prefix}_phone`]: phone,
  [`${prefix}_district`]: district,
  [`${prefix}_address`]: address,
});

const P = {
  chanHome: { name: 'Chan Tai Man', phone: '91234567', district: 'wan_chai', address: 'Flat B, 18/F, 100 Jaffe Road' },
  chanOffice: { name: 'Chan Tai Man', phone: '91234567', district: 'central_western', address: '8/F, 33 Des Voeux Road Central' },
  chanEast: { name: 'Chan Tai Man', phone: '91234567', district: 'eastern', address: 'Flat 6A, 1 Tai Koo Shing Road' },
  gadget: { name: 'Golden Gadget Store', phone: '61234567', district: 'sham_shui_po', address: 'Shop 18, G/F, 80 Ki Lung Street' },
  gadgetKt: { name: 'Golden Gadget Store', phone: '61234567', district: 'kwun_tong', address: 'Unit 5, 12/F, 223 Hoi Bun Road' },
  wong: { name: 'Wong Suk Fun', phone: '92234567', district: 'yau_tsim_mong', address: 'Room 1203, 58 Mody Road, Tsim Sha Tsui' },
  cheung: { name: 'Cheung Ka Yan', phone: '93334444', district: 'sha_tin', address: 'Flat 12C, Block 3, City One Shatin' },
  cheungWork: { name: 'Cheung Ka Yan', phone: '93334444', district: 'kwun_tong', address: '15/F, 78 How Ming Street' },
  cheungKc: { name: 'Cheung Ka Yan', phone: '93334444', district: 'kwai_tsing', address: 'Flat 9F, Block 2, Kwai Chung Estate' },
  cheungTw: { name: 'Cheung Ka Yan', phone: '93334444', district: 'tsuen_wan', address: 'Flat 21D, 3 Yeung Uk Road' },
  lau: { name: 'Lau Wing Sze', phone: '64445555', district: 'wan_chai', address: '22/F, 33 Hennessy Road' },
  ng: { name: 'Ng Chi Ho', phone: '67778888', district: 'southern', address: 'Flat 3B, 9 Ap Lei Chau Drive' },
  yip: { name: 'Yip Wai Lun', phone: '68889999', district: 'islands', address: 'House 12, Tung Chung Waterfront Road' },
  so: { name: 'So Man Kit', phone: '51112222', district: 'wan_chai', address: 'Flat 7C, 2 Tin Lok Lane' },
};

export function seed(db, { now = Date.now() } = {}) {
  const at = (hoursAgo) => new Date(now - hoursAgo * 3600_000).toISOString();
  const A = DEMO_ACCOUNTS;
  const start = at(24 * 14);

  for (const u of Object.values(A)) createUser(db, { ...u, password: DEMO_PASSWORD }, { now: start, userId: u.user_id });
  for (const d of DRIVERS) {
    const u = A[d.user];
    db.prepare('INSERT INTO drivers (driver_id, user_id, name, phone, area, vehicle, status, daily_capacity) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      d.driver_id, u.user_id, u.name, u.phone, d.area, d.vehicle, 'available', d.daily_capacity,
    );
  }
  for (const [id, code, name, nameZh, district, manager, phone] of STATIONS) {
    createStation(db, { station_code: code, station_name: name, station_name_zh: nameZh, district, manager_name: manager, contact_phone: phone }, id);
  }

  const addr = (user, p, tag, isDefault = false, h = 24 * 13) =>
    createAddress(db, user.user_id, { contact_name: p.name, phone: p.phone, district: p.district, detail_address: p.address, tag, is_default: isDefault }, { now: at(h) });
  addr(A.shipper, P.chanHome, 'Home', true);
  addr(A.shipper, P.chanOffice, 'Office');
  addr(A.shipper, P.wong, 'Customer');
  addr(A.shipper, P.cheung, 'Customer');
  addr(A.shipper2, P.gadget, 'Shop', true);
  addr(A.shipper2, P.cheungTw, 'Customer');

  const D1 = 'D-001';
  const D2 = 'D-002';
  const D3 = 'D-003';
  const drvUser = { [D1]: A.driverHk, [D2]: A.driverKln, [D3]: A.driverNt };

  /**
   * Create one order and replay its history. Steps are [action, hoursAgo, extra].
   * Actions: pickupTask, pickup, arrive, linehaul, deliveryTask, outForDelivery, deliver, exception, resume, return, returned, cancel.
   */
  function order(tn, owner, input, createdH, steps = []) {
    createOrder(db, owner, input, { now: at(createdH), trackingNumber: tn });
    const tasks = {};
    for (const [action, h, x = {}] of steps) {
      const t = at(h);
      switch (action) {
        case 'pickupTask':
        case 'deliveryTask': {
          const type = action === 'pickupTask' ? 'pickup' : 'delivery';
          const [res] = dispatch(db, A.admin, { trackingNumbers: [tn], driverId: x.driver, taskType: type }, { now: t });
          if (!res.ok) throw new Error(`seed dispatch failed for ${tn}: ${res.error}`);
          tasks[type] = { id: res.task_id, driver: x.driver };
          break;
        }
        case 'pickup':
          confirmPickup(db, drvUser[tasks.pickup.driver], tasks.pickup.id, { scanned: tn }, { now: t });
          break;
        case 'arrive':
          transition(db, tn, 'sorting', { actorId: A.admin.user_id, now: t });
          break;
        case 'linehaul':
          transition(db, tn, 'line_haul', { actorId: A.admin.user_id, now: t });
          break;
        case 'outForDelivery':
          startDelivery(db, drvUser[tasks.delivery.driver], tasks.delivery.id, { scanned: tn }, { now: t });
          break;
        case 'deliver':
          completeDelivery(db, drvUser[tasks.delivery.driver], tasks.delivery.id, { signed_by: x.signer, proof_note: x.note }, { now: t });
          break;
        case 'exception':
          reportException(db, drvUser[tasks.delivery.driver], tasks.delivery.id, { reason: x.reason }, { now: t });
          break;
        case 'return':
          resolveException(db, A.admin, tn, { action: 'return', note: x.note }, { now: t });
          break;
        case 'cancel':
          cancelOrder(db, owner, tn, { reason: x.reason, now: t });
          break;
        default:
          throw new Error(`unknown seed action ${action}`);
      }
    }
  }

  // Prepaid orders default to FPS; some use other channels so the Settlement page shows every payment method.
  const std = { service: 'standard', item_type: 'parcel', payment_method: 'prepaid' };

  // 1. Delivered yesterday – the sample number shown on the tracking page.
  order('SJ8823449102', A.shipper, { ...std, ...party('sender', P.chanHome), ...party('recipient', P.wong), weight: 2.5, dimensions: '40x30x20', declared_value: 500 }, 30, [
    ['pickupTask', 29.5, { driver: D1 }], ['pickup', 28], ['arrive', 26], ['linehaul', 22],
    ['deliveryTask', 21, { driver: D2 }], ['outForDelivery', 9], ['deliver', 6, { signer: 'Wong Suk Fun' }],
  ]);
  // 2. Picked up (the TC-01 "valid number" example).
  order('SJ3990135055', A.shipper, { ...std, payment_channel: 'card', ...party('sender', P.chanEast), ...party('recipient', P.cheung), weight: 1.2 }, 5, [
    ['pickupTask', 4.5, { driver: D1 }], ['pickup', 3],
  ]);
  // 3. Pending pickup, not yet assigned (use it for the live cancel or dispatch demo).
  order('SJ9810594420', A.shipper, { ...std, ...party('sender', P.chanOffice), ...party('recipient', P.wong), weight: 0.6, item_type: 'document' }, 1);
  // 4. Pending pickup, assigned to the Kowloon driver (live pickup-scan demo). Cash on delivery.
  order('SJ5520184736', A.shipper2, { ...std, payment_method: 'cod', ...party('sender', P.gadget), ...party('recipient', P.cheungTw), weight: 1.8 }, 2, [
    ['pickupTask', 1.5, { driver: D2 }],
  ]);
  // 5. Sorting at the origin station.
  order('SJ6604172290', A.shipper2, { ...std, payment_channel: 'alipayhk', ...party('sender', P.gadgetKt), ...party('recipient', P.lau), weight: 4.1, dimensions: '50x40x30' }, 7, [
    ['pickupTask', 6.5, { driver: D2 }], ['pickup', 5], ['arrive', 4],
  ]);
  // 6. In line-haul transit, waiting for a delivery driver (live dispatch demo).
  order('SJ7731025584', A.shipper, { service: 'cold_chain', item_type: 'perishable', payment_method: 'prepaid', payment_channel: 'octopus', ...party('sender', P.chanHome), ...party('recipient', P.wong), weight: 3.2 }, 9, [
    ['pickupTask', 8.5, { driver: D1 }], ['pickup', 7.5], ['arrive', 6], ['linehaul', 3],
  ]);
  // 7. Out for delivery to Wong Suk Fun, cash on delivery (live delivery / recipient-sign demo).
  order('SJ4418820037', A.shipper, { ...std, payment_method: 'cod', ...party('sender', P.chanOffice), ...party('recipient', P.wong), weight: 2.0 }, 26, [
    ['pickupTask', 25.5, { driver: D1 }], ['pickup', 24], ['arrive', 22], ['linehaul', 18],
    ['deliveryTask', 17, { driver: D2 }], ['outForDelivery', 1],
  ]);
  // 8. Delivered, COD collected – waiting for admin reconciliation.
  order('SJ2209381145', A.shipper2, { ...std, payment_method: 'cod', ...party('sender', P.gadget), ...party('recipient', P.cheungWork), weight: 0.9 }, 50, [
    ['pickupTask', 49.5, { driver: D2 }], ['pickup', 48], ['arrive', 46], ['linehaul', 42],
    ['deliveryTask', 41, { driver: D2 }], ['outForDelivery', 33], ['deliver', 30, { signer: 'Reception (Ms. Ho)' }],
  ]);
  // 9. Delivered three days ago (has a resolved damage ticket).
  order('SJ1187264403', A.shipper, { ...std, payment_channel: 'payme', item_type: 'fragile', ...party('sender', P.chanEast), ...party('recipient', P.ng), weight: 5.5, declared_value: 1200, insured: true }, 80, [
    ['pickupTask', 79.5, { driver: D1 }], ['pickup', 78], ['arrive', 76], ['linehaul', 72],
    ['deliveryTask', 71, { driver: D1 }], ['outForDelivery', 58], ['deliver', 55, { signer: 'Ng Chi Ho' }],
  ]);
  // 10. Delivery exception – recipient not home (has an open ticket).
  order('SJ3345098812', A.shipper2, { ...std, payment_channel: 'wechatpay', ...party('sender', P.gadget), ...party('recipient', P.cheungKc), weight: 1.5 }, 28, [
    ['pickupTask', 27.5, { driver: D2 }], ['pickup', 26], ['arrive', 24], ['linehaul', 20],
    ['deliveryTask', 19, { driver: D3 }], ['outForDelivery', 5], ['exception', 3, { reason: 'Recipient not at home, no answer by phone' }],
  ]);
  // 11. Returning to shipper after a failed delivery (address could not be found).
  order('SJ8090417726', A.shipper, { ...std, payment_channel: 'card', ...party('sender', P.chanHome), ...party('recipient', P.yip), weight: 2.2 }, 60, [
    ['pickupTask', 59.5, { driver: D1 }], ['pickup', 58], ['arrive', 56], ['linehaul', 50],
    ['deliveryTask', 49, { driver: D3 }], ['outForDelivery', 30], ['exception', 28, { reason: 'Address does not exist' }],
    ['return', 20, { note: 'Shipper confirmed: return parcel' }],
  ]);
  // 12. Cancelled before pickup (prepaid → refunded).
  order('SJ6201557309', A.shipper, { ...std, payment_channel: 'payme', ...party('sender', P.chanHome), ...party('recipient', P.cheung), weight: 1.0 }, 36, [
    ['cancel', 35, { reason: 'Customer changed delivery date' }],
  ]);
  // 13. Same-district, same-day document delivered today.
  order('SJ5078843321', A.shipper, { service: 'same_day', item_type: 'document', payment_method: 'prepaid', payment_channel: 'octopus', ...party('sender', P.chanHome), ...party('recipient', P.so), weight: 0.3 }, 7, [
    ['pickupTask', 6.8, { driver: D1 }], ['pickup', 6.5], ['arrive', 5.5], ['linehaul', 5],
    ['deliveryTask', 4.8, { driver: D1 }], ['outForDelivery', 4], ['deliver', 3, { signer: 'So Man Kit' }],
  ]);

  // Tickets
  createTicket(db, A.recipient2, { tracking_number: 'SJ3345098812', category: 'delayed', description: 'The driver said nobody was home but I was home all afternoon. Please deliver again tomorrow after 6 pm.' }, { now: at(2), id: 'TK-1001' });
  const t2 = createTicket(db, A.shipper, { tracking_number: 'SJ1187264403', category: 'damaged', description: 'Recipient says one corner of the box was crushed and a glass inside is cracked.' }, { now: at(50), id: 'TK-1002' });
  updateTicket(db, A.admin, t2.ticket_id, { status: 'resolved', resolution: 'Checked photos from the recipient. Insured item – HK$ 300 compensation paid to the shipper.' }, { now: at(30) });
  const t3 = createTicket(db, A.recipient, { tracking_number: 'SJ8823449102', category: 'damaged', description: 'The outer box was wet when it arrived. Contents look fine.' }, { now: at(4), id: 'TK-1003' });
  updateTicket(db, A.admin, t3.ticket_id, { status: 'in_progress', resolution: 'Asked the Kowloon delivery team to check the van for leaks.' }, { now: at(2) });

  return db;
}

// CLI: npm run seed
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  for (const suffix of ['', '-wal', '-shm']) {
    const f = DEFAULT_DB_FILE + suffix;
    if (existsSync(f)) rmSync(f);
  }
  const db = openDatabase();
  seed(db);
  const n = db.prepare('SELECT COUNT(*) AS n FROM orders').get().n;
  db.close();
  console.log(`Seeded ${DEFAULT_DB_FILE} with ${n} demo orders. Demo password for every account: ${DEMO_PASSWORD}`);
}
