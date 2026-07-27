// Tests for createLeadingTrailingThrottle. The bug this guards against: a
// naive leading-edge throttle drops trailing changes entirely (a burst
// that lands during the cooldown never gets reflected), while a naive
// trailing-only debounce delays even a single, isolated trigger by the
// full wait — this helper must do neither.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLeadingTrailingThrottle } from '../leading-trailing-throttle.js';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createLeadingTrailingThrottle', () => {
  it('fires immediately on the first call (leading edge)', () => {
    const fn = vi.fn();
    const trigger = createLeadingTrailingThrottle(fn, 300);

    trigger();

    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('does not double-fire for a single isolated call', () => {
    const fn = vi.fn();
    const trigger = createLeadingTrailingThrottle(fn, 300);

    trigger();
    vi.advanceTimersByTime(1000); // well past the cooldown window

    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('collapses a burst into exactly one leading + one trailing call', () => {
    const fn = vi.fn();
    const trigger = createLeadingTrailingThrottle(fn, 300);

    trigger(); // leading call, fires now
    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(10); // still well inside the 300ms window
      trigger();
    }
    expect(fn).toHaveBeenCalledTimes(1); // trailing hasn't landed yet

    vi.advanceTimersByTime(300); // let the (repeatedly-extended) window elapse
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('forces a trailing call via maxWaitMs under continuous triggering', () => {
    const fn = vi.fn();
    const trigger = createLeadingTrailingThrottle(fn, 300, 1000);

    trigger(); // leading call at t=0
    // Re-trigger every 100ms for exactly one maxWaitMs window (10 * 100 =
    // 1000ms). Each call extends the 300ms cooldown, so without maxWaitMs
    // the trailing call would never fire — this crosses exactly one
    // 1000ms boundary, forcing exactly one more call.
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(100);
      trigger();
    }

    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('forces a call at every maxWaitMs boundary under sustained continuous triggering', () => {
    const fn = vi.fn();
    const trigger = createLeadingTrailingThrottle(fn, 300, 1000);

    trigger(); // leading call at t=0
    // 3000ms of continuous re-triggering spans three 1000ms boundaries,
    // so staleness is bounded at each one rather than compounding forever.
    for (let i = 0; i < 30; i++) {
      vi.advanceTimersByTime(100);
      trigger();
    }

    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('starts a fresh leading call once a prior burst has fully settled', () => {
    const fn = vi.fn();
    const trigger = createLeadingTrailingThrottle(fn, 300);

    trigger();
    vi.advanceTimersByTime(300); // cooldown elapses, no further calls queued
    expect(fn).toHaveBeenCalledTimes(1);

    trigger(); // a genuinely new, later event
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
