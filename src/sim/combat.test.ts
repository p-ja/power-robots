import { describe, expect, it } from 'vitest';
import { board1 } from '../boards/board1';
import type { BoardData, Vehicle } from '../boards/types';
import { IDLE_COMMAND } from './ai';
import { applyDamage, canHit, regenerate, separate, stepAttack } from './combat';
import { createFighter, ENEMY_ORDER, type Fighter, FIGHTERS, nextEnemy } from './fighters';
import { SIM_DT } from './loop';
import type { Command } from './robot';
import { createWorld, stepWorld, type World } from './world';

const IDLE = IDLE_COMMAND;
const HIT: Command = { ...IDLE, attack: true };
const GRAB: Command = { ...IDLE, grab: true };
const ROBOT_ATTACK = FIGHTERS.robot.attack;
const DRAGON_ATTACK = FIGHTERS.dragon.attack;

/** Flat empty board; robot at the origin facing −z, dragon `gap` metres in front of it (circle to circle), facing the robot. */
function arena(gap = 2, vehicles: Vehicle[] = []): World {
  const board: BoardData = { ...board1, paths: [], buildings: [], vehicles };
  const w = createWorld(board);
  const d = FIGHTERS.robot.body.radius + FIGHTERS.dragon.body.radius + gap;
  return {
    ...w,
    fighters: [createFighter('robot', { x: 0, z: 0 }, 0), createFighter('dragon', { x: 0, z: -d }, Math.PI)],
  };
}

function run(w: World, cmd: Command, seconds: number): World {
  const steps = Math.round(seconds / SIM_DT);
  for (let k = 0; k < steps; k++) w = stepWorld(w, cmd, SIM_DT);
  return w;
}

/** A frozen dragon (its AI would otherwise walk and strike). */
function frozen(w: World, patch: Partial<Fighter> = {}): World {
  const fighters = w.fighters.slice();
  fighters[1] = { ...fighters[1], ...patch, defeatedAt: null };
  return { ...w, fighters };
}

describe('stepAttack', () => {
  const idle = createFighter('robot', { x: 0, z: 0 }, 0).attack;

  it('starts on a fresh press and strikes once the wind-up is over', () => {
    let a = stepAttack(idle, ROBOT_ATTACK, true, 0, true);
    expect(a.attack.phase).toBe('windup');
    expect(a.strike).toBe(false);
    a = stepAttack(a.attack, ROBOT_ATTACK, true, ROBOT_ATTACK.windup, true);
    expect(a.strike).toBe(true);
    expect(a.attack.phase).toBe('recover');
    a = stepAttack(a.attack, ROBOT_ATTACK, true, ROBOT_ATTACK.windup + ROBOT_ATTACK.recover, true);
    expect(a.attack.phase).toBe('idle');
    // Still held: no new blow.
    a = stepAttack(a.attack, ROBOT_ATTACK, true, 1, true);
    expect(a.attack.phase).toBe('idle');
  });

  it('does not start when it may not (busy hand) and alternates sides', () => {
    expect(stepAttack(idle, ROBOT_ATTACK, true, 0, false).attack.phase).toBe('idle');
    const first = stepAttack(idle, ROBOT_ATTACK, true, 0, true).attack.side;
    const second = stepAttack({ ...idle, side: first }, ROBOT_ATTACK, true, 0, true).attack.side;
    expect(second).not.toBe(first);
  });
});

describe('canHit', () => {
  const robot = (x: number, z: number, yaw = 0, y = 0): Fighter => {
    const f = createFighter('robot', { x, z }, yaw);
    return { ...f, body: { ...f.body, y } };
  };
  const dragonAt = (z: number) => createFighter('dragon', { x: 0, z }, 0);
  const R = FIGHTERS.dragon.body.radius;

  it('hits in reach and in front', () => {
    expect(canHit(robot(0, 0), dragonAt(-(R + ROBOT_ATTACK.reach - 0.1)))).toBe(true);
    expect(canHit(robot(0, 0), dragonAt(-(R + ROBOT_ATTACK.reach + 0.1)))).toBe(false);
  });

  it('misses behind, to the side and far above', () => {
    expect(canHit(robot(0, 0, Math.PI), dragonAt(-10))).toBe(false);
    expect(canHit(robot(0, 0, Math.PI / 2), dragonAt(-10))).toBe(false);
    expect(canHit(robot(0, 0, 0, 7), dragonAt(-10))).toBe(false);
  });
});

describe('damage, regeneration, separation', () => {
  it('takes health, pushes away and defeats at 0', () => {
    const f = createFighter('dragon', { x: 0, z: -10 }, 0);
    const hit = applyDamage(f, 25, { x: 0, z: 0 }, 6, 2);
    expect(hit.health).toBe(FIGHTERS.dragon.maxHealth - 25);
    expect(hit.hitAt).toBe(2);
    expect(hit.body.velocity.z).toBeCloseTo(-6);
    const done = applyDamage({ ...f, health: 10 }, 25, { x: 0, z: 0 }, 6, 3);
    expect(done.health).toBe(0);
    expect(done.defeatedAt).toBe(3);
  });

  it('the robot wins health back slowly, only after a quiet spell; the dragon never', () => {
    const r = { ...createFighter('robot', { x: 0, z: 0 }, 0), health: 50, hitAt: 10 };
    expect(regenerate(r, 1, 12).health).toBe(50);
    expect(regenerate(r, 1, 16).health).toBeCloseTo(50.5);
    expect(regenerate({ ...r, health: 99.9 }, 1, 16).health).toBe(100);
    const d = { ...createFighter('dragon', { x: 0, z: 0 }, 0), health: 50 };
    expect(regenerate(d, 1, 100).health).toBe(50);
  });

  it('pushes overlapping fighters apart', () => {
    const [a, b] = separate(createFighter('robot', { x: 0, z: 0 }, 0), createFighter('dragon', { x: 0, z: -4 }, 0));
    expect(Math.hypot(a.body.position.x - b.body.position.x, a.body.position.z - b.body.position.z)).toBeCloseTo(
      FIGHTERS.robot.body.radius + FIGHTERS.dragon.body.radius,
    );
  });
});

describe('fighting in the world', () => {
  it('a punch hurts the dragon once per blow', () => {
    let w = frozen(arena());
    w = run(w, HIT, 0.4);
    expect(w.fighters[1].health).toBe(FIGHTERS.dragon.maxHealth - ROBOT_ATTACK.damage);
  });

  it('the robot cannot punch while its hand is busy, nor grab during a punch', () => {
    const car: Vehicle = { kind: 'car', position: { x: 4, z: -6 }, rotation: 0, color: '#f00' };
    let w = frozen(arena(2, [car]));
    w = run(stepWorld(w, GRAB, SIM_DT), IDLE, 0.1);
    expect(w.hand.phase).toBe('reaching');
    w = run(w, HIT, 0.4);
    expect(w.fighters[1].health).toBe(FIGHTERS.dragon.maxHealth);

    let v = frozen(arena(2, [car]));
    v = stepWorld(v, HIT, SIM_DT);
    v = stepWorld(v, { ...HIT, grab: true }, SIM_DT);
    expect(v.hand.phase).toBe('idle');
  });

  it('the dragon walks up, strikes with a visible wind-up and loses to nobody standing still', () => {
    let w = arena(80);
    w = run(w, IDLE, 12);
    const gap = Math.hypot(w.fighters[1].body.position.x, w.fighters[1].body.position.z) - FIGHTERS.robot.body.radius;
    expect(gap).toBeLessThan(DRAGON_ATTACK.reach);
    expect(w.fighters[0].health).toBeLessThan(100);
  });

  it('a robot that only stands and punches wins easily: the first enemy is no challenge', () => {
    let x = arena();
    // Mash: press and release every step pair.
    for (let k = 0; k < 60 * 20 && x.match.phase === 'fighting'; k++) x = stepWorld(x, k % 2 ? IDLE : HIT, SIM_DT);
    expect(x.match.phase).toBe('won');
    expect(x.fighters[0].health).toBeGreaterThanOrEqual(60);
    expect(x.fighters[0].health).toBeLessThan(100);
  });

  it('defeating the dragon wins; a defeated dragon does not move', () => {
    let w = frozen(arena(), { health: 5 });
    w = run(w, HIT, 0.4);
    expect(w.fighters[1].defeatedAt).not.toBeNull();
    expect(w.match.phase).toBe('won');
    const at = w.fighters[1].body.position;
    w = run(w, IDLE, 1);
    expect(w.fighters[1].body.position).toEqual(at);
    expect(w.match.phase).toBe('won');
  });

  it('when both fall in the same step, the player wins', () => {
    let w = arena();
    const fighters = w.fighters.slice();
    fighters[0] = { ...fighters[0], health: 5, attack: { ...fighters[0].attack, phase: 'windup', since: 0 } };
    fighters[1] = { ...fighters[1], health: 5, attack: { ...fighters[1].attack, phase: 'windup', since: 0 } };
    w = { ...w, time: Math.max(ROBOT_ATTACK.windup, DRAGON_ATTACK.windup), fighters };
    w = stepWorld(w, IDLE, SIM_DT);
    expect(w.fighters[0].defeatedAt).not.toBeNull();
    expect(w.fighters[1].defeatedAt).not.toBeNull();
    expect(w.match.phase).toBe('won');
  });

  it('a defeated robot drops and wrecks what it holds', () => {
    const car: Vehicle = { kind: 'car', position: { x: 4, z: 6 }, rotation: 0, color: '#f00' };
    let w = frozen(arena(60, [car]));
    w = { ...w, fighters: [{ ...w.fighters[0], body: { ...w.fighters[0].body, yaw: Math.PI } }, w.fighters[1]] };
    w = run(stepWorld(w, GRAB, SIM_DT), IDLE, 0.6);
    expect(w.hand.phase).toBe('holding');
    const fighters = w.fighters.slice();
    fighters[0] = applyDamage(fighters[0], 100, { x: 0, z: -1 }, 0, w.time);
    w = stepWorld({ ...w, fighters }, IDLE, SIM_DT);
    expect(w.match.phase).toBe('lost');
    expect(w.hand.vehicle).toBeNull();
    expect(w.vehicles[0].status).toBe('wrecked');
  });
});

describe('thrown vehicles and fighters', () => {
  // A car flies about 40 m, a truck 15–20 m.
  const thrownAt = (kind: Vehicle['kind']) => {
    const v: Vehicle = { kind, position: { x: 0, z: -6 }, rotation: Math.PI / 2, color: '#f00' };
    let w = frozen(arena(kind === 'car' ? 25 : 8, [v]));
    w = run(stepWorld(w, GRAB, SIM_DT), IDLE, 1.1);
    expect(w.hand.phase).toBe('holding');
    // Look at the dragon: it is low, a throw with a level gaze flies over it.
    const robot = w.fighters[0].body;
    const dragon = w.fighters[1].body;
    const drop = FIGHTERS.robot.body.eyeHeight - FIGHTERS.dragon.body.height / 2;
    const pitchDelta = -Math.atan2(drop, robot.position.z - dragon.position.z);
    w = stepWorld(w, { ...IDLE, pitchDelta }, SIM_DT);
    w = run(stepWorld(w, GRAB, SIM_DT), IDLE, 1);
    return w;
  };

  it('a thrown car takes 25, a truck 50', () => {
    expect(thrownAt('car').fighters[1].health).toBe(FIGHTERS.dragon.maxHealth - 25);
    expect(thrownAt('truck').fighters[1].health).toBe(FIGHTERS.dragon.maxHealth - 50);
  });

  it('never hits its thrower', () => {
    const w = thrownAt('car');
    expect(w.fighters[0].health).toBe(100);
  });
});

describe('the computer', () => {
  it('stands still once the player is defeated', () => {
    let w = arena(30);
    const fighters = w.fighters.slice();
    fighters[0] = applyDamage(fighters[0], 100, { x: 0, z: -1 }, 0, 0);
    w = { ...w, fighters, match: { phase: 'lost', since: 0 } };
    const at = w.fighters[1].body.position;
    w = run(w, IDLE, 2);
    expect(w.fighters[1].body.position).toEqual(at);
  });

  it('turns towards the player before walking', () => {
    let w = arena(60);
    const fighters = w.fighters.slice();
    fighters[1] = { ...fighters[1], body: { ...fighters[1].body, yaw: 0 } }; // facing away
    w = run({ ...w, fighters }, IDLE, 0.5);
    expect(Math.abs(w.fighters[1].body.velocity.z)).toBeLessThan(1);
    w = run(w, IDLE, 3);
    expect(w.fighters[1].body.velocity.z).toBeGreaterThan(1); // walking towards +z, the robot
  });
});

describe('the order of enemies', () => {
  it('goes to the next one, and from the last back to the first', () => {
    const order = ['a', 'b', 'c'];
    expect(nextEnemy('a', order)).toBe('b');
    expect(nextEnemy('b', order)).toBe('c');
    expect(nextEnemy('c', order)).toBe('a');
    expect(nextEnemy('a', ['a'])).toBe('a');
  });

  it('the world puts up the enemy asked for, by default the first', () => {
    expect(createWorld(board1).fighters[1].kind).toBe(ENEMY_ORDER[0]);
    for (const kind of ENEMY_ORDER)
      expect(createWorld(board1, 1, kind).fighters.map((f) => f.kind)).toEqual(['robot', kind]);
  });
});

describe('the world spawns the enemy', () => {
  it('one, far from the start; the same seed gives the same spot', () => {
    const a = createWorld(board1, 5);
    expect(createWorld(board1, 5).fighters[1].body.position).toEqual(a.fighters[1].body.position);
    expect(createWorld(board1, 6).fighters[1].body.position).not.toEqual(a.fighters[1].body.position);
  });
});
