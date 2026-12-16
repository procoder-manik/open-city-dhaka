/**
 * Shop robbery and extortion (চাঁদাবাজি). Pure logic, unit tested.
 *
 * Every stall/shop keeps a till. Robbing it takes the whole cash (a real crime: about
 * one star) but the shopkeeper only hands it over with a gun pointed at them or after
 * being threatened. Extortion is the slow, quieter way: a scared shopkeeper — or one
 * who knows the hero's reputation — pays a small "protection" fee every couple of minutes.
 * The till refills after a while, so shops can be hit again.
 */

/** Till after a refill (৳). */
export const TILL_MIN = 300;
export const TILL_MAX = 900;
/** Seconds until a robbed till is full again. */
export const ROB_COOLDOWN = 180;
/** Seconds between two protection payments from the same shop. */
export const EXTORT_COOLDOWN = 120;
export const EXTORT_MIN = 60;
export const EXTORT_MAX = 160;
/** A shopkeeper at least this scared gives in. */
export const FEAR_TO_GIVE_IN = 0.5;
/** Notoriety at which shopkeepers pay up without a threat first. */
export const FEARED_NOTORIETY = 6;

export interface ShopTill {
  cash: number;
  robCooldown: number;
  extortCooldown: number;
}

export interface ShopFacts {
  /** Hero has the pistol out (ammo > 0). */
  armed: boolean;
  /** Shopkeeper fear 0..1. */
  fear: number;
  /** Hero's notoriety (reputation as a mastan). */
  notoriety: number;
}

export type ShopResult =
  { ok: true; amount: number } | { ok: false; reason: 'empty' | 'notScared' | 'cooldown' };

const randInt = (min: number, max: number, r: number) => min + Math.floor(r * (max - min + 1));

export function newTill(rand: () => number = Math.random): ShopTill {
  return { cash: randInt(TILL_MIN, TILL_MAX, rand()), robCooldown: 0, extortCooldown: 0 };
}

/** Cooldowns run down; a robbed till fills again when its cooldown ends. */
export function tickTill(t: ShopTill, dt: number, rand: () => number = Math.random): void {
  if (t.robCooldown > 0) {
    t.robCooldown = Math.max(0, t.robCooldown - dt);
    if (t.robCooldown === 0) t.cash = randInt(TILL_MIN, TILL_MAX, rand());
  }
  if (t.extortCooldown > 0) t.extortCooldown = Math.max(0, t.extortCooldown - dt);
}

export function canRob(t: ShopTill): boolean {
  return t.robCooldown <= 0 && t.cash > 0;
}

export function canExtort(t: ShopTill): boolean {
  return t.extortCooldown <= 0;
}

/** Empty the till. Needs a gun or a scared shopkeeper. */
export function robTill(t: ShopTill, f: ShopFacts): ShopResult {
  if (!canRob(t)) return { ok: false, reason: 'empty' };
  if (!f.armed && f.fear < FEAR_TO_GIVE_IN) return { ok: false, reason: 'notScared' };
  const amount = t.cash;
  t.cash = 0;
  t.robCooldown = ROB_COOLDOWN;
  // Nobody pays protection right after being robbed
  t.extortCooldown = Math.max(t.extortCooldown, EXTORT_COOLDOWN);
  return { ok: true, amount };
}

/** Ask for protection money. A refusal still counts as asking (cooldown starts). */
export function extort(t: ShopTill, f: ShopFacts, rand: () => number = Math.random): ShopResult {
  if (!canExtort(t)) return { ok: false, reason: 'cooldown' };
  const scared = f.armed || f.fear >= FEAR_TO_GIVE_IN || f.notoriety >= FEARED_NOTORIETY;
  if (!scared) {
    // Turned down: try again a bit later (after a threat, say)
    t.extortCooldown = 10;
    return { ok: false, reason: 'notScared' };
  }
  // Famous mastans get a little more
  const bonus = Math.min(1, f.notoriety / 30);
  const amount = Math.min(
    t.cash,
    Math.round(randInt(EXTORT_MIN, EXTORT_MAX, rand()) * (1 + bonus)),
  );
  if (amount <= 0) return { ok: false, reason: 'empty' };
  t.cash -= amount;
  t.extortCooldown = EXTORT_COOLDOWN;
  return { ok: true, amount };
}
