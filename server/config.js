// Shared business constants (single source of truth for server and tests).

export const ROLES = ['shipper', 'recipient', 'driver', 'admin'];
export const SELF_REGISTER_ROLES = ['shipper', 'recipient'];

export const REGIONS = {
  hk_island: { en: 'Hong Kong Island', zh: '香港島' },
  kowloon: { en: 'Kowloon', zh: '九龍' },
  new_territories: { en: 'New Territories', zh: '新界' },
};

// The 18 districts of Hong Kong, grouped by region.
export const DISTRICTS = {
  central_western: { region: 'hk_island', en: 'Central and Western', zh: '中西區' },
  wan_chai: { region: 'hk_island', en: 'Wan Chai', zh: '灣仔區' },
  eastern: { region: 'hk_island', en: 'Eastern', zh: '東區' },
  southern: { region: 'hk_island', en: 'Southern', zh: '南區' },
  yau_tsim_mong: { region: 'kowloon', en: 'Yau Tsim Mong', zh: '油尖旺區' },
  sham_shui_po: { region: 'kowloon', en: 'Sham Shui Po', zh: '深水埗區' },
  kowloon_city: { region: 'kowloon', en: 'Kowloon City', zh: '九龍城區' },
  wong_tai_sin: { region: 'kowloon', en: 'Wong Tai Sin', zh: '黃大仙區' },
  kwun_tong: { region: 'kowloon', en: 'Kwun Tong', zh: '觀塘區' },
  kwai_tsing: { region: 'new_territories', en: 'Kwai Tsing', zh: '葵青區' },
  tsuen_wan: { region: 'new_territories', en: 'Tsuen Wan', zh: '荃灣區' },
  tuen_mun: { region: 'new_territories', en: 'Tuen Mun', zh: '屯門區' },
  yuen_long: { region: 'new_territories', en: 'Yuen Long', zh: '元朗區' },
  north: { region: 'new_territories', en: 'North', zh: '北區' },
  tai_po: { region: 'new_territories', en: 'Tai Po', zh: '大埔區' },
  sha_tin: { region: 'new_territories', en: 'Sha Tin', zh: '沙田區' },
  sai_kung: { region: 'new_territories', en: 'Sai Kung', zh: '西貢區' },
  islands: { region: 'new_territories', en: 'Islands', zh: '離島區' },
};

export const SERVICES = {
  standard: { base: 60, en: 'Standard express', zh: '標準快遞' },
  same_day: { base: 90, en: 'Same-day', zh: '同城即日' },
  cold_chain: { base: 120, en: 'Cold chain', zh: '冷鏈配送' },
};

export const ITEM_TYPES = ['document', 'parcel', 'fragile', 'perishable'];
export const PAYMENT_METHODS = ['prepaid', 'cod'];
// How a prepaid order is paid (all simulated in this demo). The prefix starts the transaction ID, e.g. OCT88234491.
export const PAYMENT_CHANNELS = ['fps', 'card', 'octopus', 'payme', 'alipayhk', 'wechatpay'];
export const PAYMENT_CHANNEL_PREFIX = { fps: 'FPS', card: 'CARD', octopus: 'OCT', payme: 'PAYME', alipayhk: 'ALIPAY', wechatpay: 'WECHAT' };
export const TICKET_CATEGORIES = ['damaged', 'delayed', 'lost', 'wrong_address', 'other'];
export const TICKET_STATUSES = ['open', 'in_progress', 'resolved'];

// Freight rules (Dynamic Freight Engine).
export const FREIGHT = {
  includedKg: 2, // first 2 kg are covered by the base fare
  perExtraKg: 10, // HK$ per additional (started) kg
  crossDistrictRate: 0.25, // +25% when sender and recipient are in different districts
  insuranceRate: 0.01, // 1% of declared value
  insuranceMin: 5,
  maxWeightKg: 30,
};

// Driver payout per completed task (used by the settlement module).
export const DRIVER_PAYOUT = { pickup: 12, delivery: 15 };

export const MAX_BATCH_TRACKING = 20;
