import type { BoardData, Rect } from '../boards/types';
import { type Command, type RobotState, stepRobot } from './robot';

export interface World {
  board: BoardData;
  colliders: Rect[];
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
