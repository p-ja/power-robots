import type * as THREE from 'three';
import type { EnemyKind } from '../boards/types';
import type { Fighter } from '../sim/fighters';
import { createDragon } from './dragon';
import { createGodzila } from './godzila';
import { createPowerMonster } from './powerMonster';
import { createTyrannosaurus } from './tyrannosaurus';
import { createVider } from './vider';

/** What the game needs from an enemy's model. */
export interface EnemyModel {
  group: THREE.Group;
  /** Places the enemy between two simulation states; `time` is the interpolated simulation time. */
  update(prev: Fighter, curr: Fighter, alpha: number, time: number): void;
  /** Point above the head where the health bar hangs (world coordinates). */
  barAnchor(out: THREE.Vector3): THREE.Vector3;
}

/** The model of every kind of enemy. */
export const ENEMY_MODELS: Record<EnemyKind, () => EnemyModel> = {
  dragon: createDragon,
  tyrannosaurus: createTyrannosaurus,
  godzila: createGodzila,
  powerMonster: createPowerMonster,
  vider: createVider,
};
