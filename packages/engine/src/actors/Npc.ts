import * as THREE from 'three/webgpu';
import { Humanoid, NPC_LOOKS, type HumanoidLook } from './Humanoid';
import { canExtort, canRob, newTill, tickTill, type ShopTill } from '../gameplay/Shops';

export type NpcKind = 'person' | 'stall' | 'shop';
export type TalkOption = 'greet' | 'threaten' | 'snatch' | 'order' | 'grab' | 'rob' | 'extort';

export const TALK_LABELS: Record<TalkOption, string> = {
  greet: 'সালাম দাও',
  threaten: 'হুমকি দাও',
  snatch: 'ছিনতাই',
  order: 'অর্ডার',
  grab: 'ছিনিয়ে নাও',
  rob: 'ক্যাশ লুট',
  extort: 'চাঁদা চাও',
};

export interface NpcDef {
  id: string;
  /** Dialogue speaker key + look key. */
  speaker:
    | 'teaChacha'
    | 'rickshawWala'
    | 'shopkeeper'
    | 'foreigner'
    | 'pedestrian'
    | 'aunty'
    | 'driver'
    | 'police';
  /** Custom look (pedestrians); defaults to the speaker's look. */
  look?: HumanoidLook;
  kind: NpcKind;
  position: [number, number, number];
  facing: number;
  /** What ordering costs (stalls/shops). */
  price?: number;
  orderName?: string;
}

/** A standing NPC with idle life, reactions and talk options. */
export class Npc {
  readonly humanoid: Humanoid;
  readonly position: THREE.Vector3;
  wallet: number;
  snatchCooldown = 0;
  barkCooldown = 0;
  idleTimer: number;
  /** 0..1 fear after threats/snatches; makes them flinch. */
  fear = 0;
  /** Cash box of a stall/shop (robbery & extortion); null for passers-by. */
  readonly till: ShopTill | null;
  private handsUpTimer = 0;

  constructor(readonly def: NpcDef) {
    this.humanoid = new Humanoid(def.look ?? NPC_LOOKS[def.speaker]);
    this.position = new THREE.Vector3(...def.position);
    this.humanoid.root.position.copy(this.position);
    this.humanoid.root.rotation.y = def.facing;
    this.wallet = 150 + Math.floor(Math.random() * 450);
    this.idleTimer = 6 + Math.random() * 12;
    this.till = def.kind === 'person' ? null : newTill();
  }

  get options(): TalkOption[] {
    const base: TalkOption[] = ['greet', 'threaten'];
    if (this.def.kind === 'stall' || this.def.kind === 'shop') base.splice(1, 0, 'order', 'grab');
    if (this.till) {
      if (canRob(this.till)) base.push('rob');
      if (canExtort(this.till)) base.push('extort');
    }
    if (this.snatchCooldown <= 0) base.push('snatch');
    return base;
  }

  /** Cooldowns & fear decay (pedestrians call this instead of update()). */
  tick(dt: number) {
    this.snatchCooldown = Math.max(0, this.snatchCooldown - dt);
    this.barkCooldown = Math.max(0, this.barkCooldown - dt);
    this.idleTimer -= dt;
    this.fear = Math.max(0, this.fear - dt * 0.1);
    if (this.till) tickTill(this.till, dt);
    if (this.handsUpTimer > 0) {
      this.handsUpTimer -= dt;
      if (this.handsUpTimer <= 0) this.humanoid.handsUp = false;
    }
  }

  /** Hands up and scared for a few seconds (robbed at gunpoint). */
  surrender(seconds: number) {
    this.fear = 1;
    this.humanoid.handsUp = true;
    this.handsUpTimer = seconds;
  }

  update(dt: number, player: THREE.Vector3 | null) {
    this.tick(dt);
    // Turn to face the player when close, otherwise back to their post.
    let targetYaw = this.def.facing;
    if (player && player.distanceTo(this.position) < 5) {
      targetYaw = Math.atan2(player.x - this.position.x, player.z - this.position.z);
    }
    const r = this.humanoid.root;
    let diff = targetYaw - r.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    r.rotation.y += diff * (1 - Math.exp(-4 * dt));
    // Scared NPCs lean back slightly
    r.position.copy(this.position);
    this.humanoid.update(dt, {
      speed: 0,
      distance: 0,
      grounded: true,
      vy: 0,
      turnRate: 0,
      accel: -this.fear * 4,
      riding: false,
    });
  }
}

/** NPCs placed around the Phase 1 street (positions relative to the street layout). */
export function defaultNpcs(roadHalf: number, footWidth: number, curb: number): NpcDef[] {
  const teaX = roadHalf + footWidth - 0.9;
  return [
    {
      id: 'mofiz',
      speaker: 'teaChacha',
      kind: 'stall',
      position: [teaX - 0.15, curb, -10.45],
      facing: -Math.PI / 2,
      price: 10,
      orderName: 'চা',
    },
    {
      id: 'rickshaw1',
      speaker: 'rickshawWala',
      kind: 'person',
      position: [roadHalf - 0.2, 0, -15.6],
      facing: -Math.PI / 2,
    },
    {
      id: 'shop1',
      speaker: 'shopkeeper',
      kind: 'shop',
      position: [roadHalf + footWidth - 0.15, curb, 9.5],
      facing: -Math.PI / 2,
      price: 25,
      orderName: 'কোল্ড ড্রিংক্স',
    },
    {
      id: 'tourist',
      speaker: 'foreigner',
      kind: 'person',
      position: [roadHalf + 1.6, curb, -4.5],
      facing: Math.PI,
    },
  ];
}
