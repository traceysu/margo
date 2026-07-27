// Coalesces a burst of triggers into a leading call (fires immediately, so
// a single user-caused event still feels instant) plus at most one trailing
// call once the burst goes quiet (so N rapid triggers become 2 calls, not
// N). `maxWaitMs` bounds staleness if triggers keep landing back-to-back
// before the quiet window ever elapses.
//
// Built for coalescing the overlay's SSE-driven refetches (see inject.ts) —
// a bulk resolve/delete loop fires one SSE event per item, and without this
// each event would trigger its own /__margo/list + /__margo/git-state call.

export function createLeadingTrailingThrottle(
  fn: () => void,
  waitMs: number,
  maxWaitMs?: number,
): () => void {
  let cooling = false;
  let pendingTrailing = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;

  const endCooldown = (): void => {
    if (timer) clearTimeout(timer);
    if (maxTimer) clearTimeout(maxTimer);
    timer = null;
    maxTimer = null;
    cooling = false;
    if (pendingTrailing) {
      pendingTrailing = false;
      trigger();
    }
  };

  const trigger = (): void => {
    if (!cooling) {
      cooling = true;
      fn(); // leading edge
      timer = setTimeout(endCooldown, waitMs);
      if (maxWaitMs) maxTimer = setTimeout(endCooldown, maxWaitMs);
      return;
    }
    pendingTrailing = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(endCooldown, waitMs); // extend the quiet window
  };

  return trigger;
}
