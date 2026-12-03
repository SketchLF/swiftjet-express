// TC-06 Unit test – Order lifecycle state machine (matches the State Diagram)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { canTransition, allowedNext, STATUSES, TERMINAL_STATES } from '../server/services/stateMachine.js';

describe('TC-06 State machine', () => {
  test('happy path is allowed step by step', () => {
    const path = ['pending_pickup', 'picked_up', 'sorting', 'line_haul', 'out_for_delivery', 'delivered'];
    for (let i = 0; i < path.length - 1; i += 1) assert.ok(canTransition(path[i], path[i + 1]), `${path[i]} → ${path[i + 1]}`);
  });

  test('skipping a stage is not allowed', () => {
    assert.equal(canTransition('pending_pickup', 'delivered'), false);
    assert.equal(canTransition('picked_up', 'line_haul'), false);
    assert.equal(canTransition('sorting', 'out_for_delivery'), false);
  });

  test('moving backwards is not allowed', () => {
    assert.equal(canTransition('line_haul', 'sorting'), false);
    assert.equal(canTransition('delivered', 'out_for_delivery'), false);
  });

  test('cancel only from Pending Pickup', () => {
    assert.ok(canTransition('pending_pickup', 'cancelled'));
    for (const s of STATUSES.filter((x) => x !== 'pending_pickup')) assert.equal(canTransition(s, 'cancelled'), false, s);
  });

  test('terminal states (Delivered, Returned, Cancelled) allow nothing', () => {
    for (const s of TERMINAL_STATES) assert.deepEqual(allowedNext(s), [], s);
  });

  test('exception can be raised from every Delivery Operations state', () => {
    for (const s of ['picked_up', 'sorting', 'line_haul', 'out_for_delivery']) assert.ok(canTransition(s, 'delivery_exception'), s);
    assert.equal(canTransition('pending_pickup', 'delivery_exception'), false);
  });

  test('exception resumes ONLY to the previous stage', () => {
    assert.ok(canTransition('delivery_exception', 'sorting', 'sorting'));
    assert.equal(canTransition('delivery_exception', 'out_for_delivery', 'sorting'), false);
    assert.deepEqual(allowedNext('delivery_exception', 'line_haul').sort(), ['line_haul', 'returning']);
  });

  test('return path: exception → returning → returned', () => {
    assert.ok(canTransition('delivery_exception', 'returning', 'out_for_delivery'));
    assert.ok(canTransition('returning', 'returned'));
    assert.equal(canTransition('returning', 'delivered'), false);
  });

  test('unknown statuses are rejected', () => {
    assert.equal(canTransition('teleported', 'delivered'), false);
    assert.equal(canTransition('pending_pickup', 'teleported'), false);
  });
});
