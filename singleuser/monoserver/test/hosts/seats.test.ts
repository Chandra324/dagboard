// The seats of a browser's runtime workers on a fake of Web Locks: a free seat or none, a
// wait for the first seat that frees, a cancelled wait, and whether a pool waits for one.
import { describe, expect, it } from 'vitest';
import { browserSeats, lockSeats, SEAT_LOCK } from '../../src/hosts/seats.ts';
import { FakeLocks } from './fake-locks.ts';

describe('the seats', () => {
  it('gives a free seat, then none once every seat is held, and the seat again once released', async () => {
    const locks = new FakeLocks();
    const seats = lockSeats(locks, 2);
    const first = await seats.take();
    const second = await seats.take();
    expect(locks.holding()).toEqual([`${SEAT_LOCK}0`, `${SEAT_LOCK}1`]);
    expect(await seats.take()).toBeUndefined();
    first!.release();
    await Promise.resolve();
    const again = await seats.take();
    expect(again).toBeDefined();
    second!.release();
    again!.release();
  });

  it('waits for the first seat that frees, and holds only that one', async () => {
    const locks = new FakeLocks();
    const seats = lockSeats(locks, 2);
    const [first, second] = [await seats.take(), await seats.take()];
    const waiting = seats.wait(new AbortController().signal);
    expect(await seats.wanted()).toBe(true);
    second!.release();
    const seat = await waiting;
    expect(locks.holding()).toEqual([`${SEAT_LOCK}0`, `${SEAT_LOCK}1`]);
    // The other request left the queue, so nothing waits
    expect(await seats.wanted()).toBe(false);
    first!.release();
    await Promise.resolve();
    expect(locks.holding()).toEqual([`${SEAT_LOCK}1`]);
    seat.release();
  });

  it('rejects a wait whose signal aborts, with its reason, and leaves no request behind', async () => {
    const locks = new FakeLocks();
    const seats = lockSeats(locks, 1);
    const held = await seats.take();
    const cancel = new AbortController();
    const waiting = seats.wait(cancel.signal);
    cancel.abort(new Error('closed'));
    await expect(waiting).rejects.toThrow('closed');
    expect(await seats.wanted()).toBe(false);
    held!.release();
  });

  it('has no seats where the scope has no Web Locks', () => {
    expect(browserSeats(3, {})).toBeUndefined();
    expect(browserSeats(3, { navigator: { locks: new FakeLocks() } })).toBeDefined();
  });
});
