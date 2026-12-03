// State Service – implements the Order Lifecycle State Diagram.
//
// Pending Pickup ──Collect──▶ [Delivery Operations: Picked Up → Sorting → Line-Haul Transit → Out for Delivery]
//      │                                  │ Exception (from any operations state)
//      └─Cancel──▶ Cancelled              ▼
//                                Delivery Exception ──[previous stage]──▶ back to that stage
//                                         └──[return approved]──▶ Returning ──▶ Returned
// Out for Delivery ──Sign for parcel──▶ Delivered

import { conflict } from './errors.js';

export const STATUSES = [
  'pending_pickup',
  'picked_up',
  'sorting',
  'line_haul',
  'out_for_delivery',
  'delivered',
  'delivery_exception',
  'returning',
  'returned',
  'cancelled',
];

/** The four states inside the "Delivery Operations" composite state. */
export const OPERATION_STATES = ['picked_up', 'sorting', 'line_haul', 'out_for_delivery'];
export const TERMINAL_STATES = ['delivered', 'returned', 'cancelled'];

const TRANSITIONS = {
  pending_pickup: ['picked_up', 'cancelled'],
  picked_up: ['sorting', 'delivery_exception'],
  sorting: ['line_haul', 'delivery_exception'],
  line_haul: ['out_for_delivery', 'delivery_exception'],
  out_for_delivery: ['delivered', 'delivery_exception'],
  delivery_exception: [...OPERATION_STATES, 'returning'],
  returning: ['returned'],
  delivered: [],
  returned: [],
  cancelled: [],
};

/**
 * Is from → to allowed? A Delivery Exception may only resume to the stage
 * it came from (the guard "[previous stage = X]" in the diagram).
 */
export function canTransition(from, to, previousStatus = null) {
  if (!TRANSITIONS[from] || !TRANSITIONS[from].includes(to)) return false;
  if (from === 'delivery_exception' && to !== 'returning') return to === previousStatus;
  return true;
}

export function allowedNext(from, previousStatus = null) {
  return (TRANSITIONS[from] || []).filter((to) => canTransition(from, to, previousStatus));
}

export function assertTransition(from, to, previousStatus = null) {
  if (!canTransition(from, to, previousStatus)) {
    throw conflict('invalid_transition', `Status cannot change from ${from} to ${to}`);
  }
}

export const isTerminal = (status) => TERMINAL_STATES.includes(status);
