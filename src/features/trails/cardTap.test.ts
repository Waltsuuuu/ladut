import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCardTap, updateCardTap } from './cardTap.ts';
import type { CardTapGesture } from './cardTap.ts';

const start = (): CardTapGesture => ({
  id: 1,
  x: 20,
  y: 30,
  started: 1000,
  scrollVersion: 3,
  cancelled: false,
  ended: false,
});

test('only a completed short stationary gesture toggles the card', () => {
  const tap = start();
  assert.equal(isCardTap(tap, 1100, 3), false);
  tap.ended = true;
  updateCardTap(tap, 23, 33);
  assert.equal(isCardTap(tap, 1100, 3), true);
  assert.equal(isCardTap(tap, 1700, 3), false);
  assert.equal(isCardTap(tap, 900, 3), false);
  assert.equal(isCardTap(null, 1100, 3), false);
});
test('vertical scrolling, horizontal dragging and returning to the start cancel a tap', () => {
  for (const [x, y] of [
    [20, 45],
    [35, 30],
    [27, 37],
  ]) {
    const tap = start();
    tap.ended = true;
    updateCardTap(tap, x, y);
    updateCardTap(tap, 20, 30);
    assert.equal(isCardTap(tap, 1100, 3), false);
  }
});
test('scroll events, cancelled pointers and multiple touches invalidate stationary taps', () => {
  const tap = start();
  tap.ended = true;
  assert.equal(isCardTap(tap, 1100, 4), false);
  tap.cancelled = true;
  assert.equal(isCardTap(tap, 1100, 3), false);
});
