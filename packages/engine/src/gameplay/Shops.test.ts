import { describe, expect, it } from 'vitest';
import {
  EXTORT_COOLDOWN,
  ROB_COOLDOWN,
  TILL_MAX,
  TILL_MIN,
  canExtort,
  canRob,
  extort,
  newTill,
  robTill,
  tickTill,
} from './Shops';

const calm = { armed: false, fear: 0, notoriety: 0 };
const gun = { armed: true, fear: 0, notoriety: 0 };

describe('shop robbery & extortion', () => {
  it('a new till holds cash in range', () => {
    expect(newTill(() => 0).cash).toBe(TILL_MIN);
    expect(newTill(() => 0.9999).cash).toBe(TILL_MAX);
  });

  it('a calm shopkeeper refuses a robbery; a gun or a threat works', () => {
    const t = newTill(() => 0.5);
    expect(robTill(t, calm)).toEqual({ ok: false, reason: 'notScared' });
    const cash = t.cash;
    expect(robTill(t, gun)).toEqual({ ok: true, amount: cash });
    expect(t.cash).toBe(0);
    expect(canRob(t)).toBe(false);
    expect(robTill(newTill(), { armed: false, fear: 0.8, notoriety: 0 }).ok).toBe(true);
  });

  it('a robbed till refills after the cooldown, and pays no protection meanwhile', () => {
    const t = newTill(() => 0.5);
    robTill(t, gun);
    expect(canExtort(t)).toBe(false);
    tickTill(t, ROB_COOLDOWN - 1, () => 0);
    expect(canRob(t)).toBe(false);
    tickTill(t, 1, () => 0);
    expect(canRob(t)).toBe(true);
    expect(t.cash).toBe(TILL_MIN);
  });

  it('extortion needs fear or reputation, then waits for the next payment', () => {
    const t = newTill(() => 0.5);
    expect(extort(t, calm, () => 0)).toEqual({ ok: false, reason: 'notScared' });
    tickTill(t, 10);
    const r = extort(t, { armed: false, fear: 0, notoriety: 6 }, () => 0);
    expect(r.ok).toBe(true);
    expect(extort(t, gun)).toEqual({ ok: false, reason: 'cooldown' });
    tickTill(t, EXTORT_COOLDOWN);
    expect(extort(t, gun, () => 0).ok).toBe(true);
  });

  it('extortion never takes more than the till', () => {
    const t = { cash: 20, robCooldown: 0, extortCooldown: 0 };
    expect(extort(t, gun, () => 1)).toEqual({ ok: true, amount: 20 });
    expect(t.cash).toBe(0);
  });
});
