import type { BoardData } from '../boards/types';
import type { Solid } from './collision';
import { type Command, type RobotState, stepRobot } from './robot';

export interface World {
  board: BoardData;
  /** Buildings: walls below their roofs, floors on top. */
  colliders: Solid[];
  robot: RobotState;
  /** Seconds of simulated time. */
  time: number;
}

export function createWorld(board: BoardData): World {
  return {
    board,
    colliders: board.buildings,
    robot: {
      position: { ...board.robotStart.position },
      velocity: { x: 0, z: 0 },
      yaw: board.robotStart.yaw,
      pitch: 0,
      stridePhase: 0,
      y: 0,
      vy: 0,
      grounded: true,
      jumpHeld: false,
      landingSpeed: 0,
      sinceLanding: 10,
    },
    time: 0,
  };
}

export function stepWorld(world: World, cmd: Command, dt: number): World {
  return {
    ...world,
    time: world.time + dt,
    robot: stepRobot(world.robot, cmd, dt, world.colliders, world.board.bounds),
  };
}
