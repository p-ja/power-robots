import type { BoardData } from '../boards/types';
import { createHand, type Hand, holdSpeedScale, stepCarry } from './carry';
import type { Solid } from './collision';
import { stepFlights } from './flight';
import { buildLanes, type LaneGraph } from './lanes';
import { type Command, ROBOT, type RobotState, stepRobot } from './robot';
import { stepTraffic } from './traffic';
import { createVehicles, stepVehicles, type VehicleState } from './vehicles';

export interface World {
  board: BoardData;
  /** Buildings: walls below their roofs, floors on top. */
  colliders: Solid[];
  /** Lanes vehicles drive on, derived from the board. */
  lanes: LaneGraph;
  robot: RobotState;
  /** The robot's hand: what it is grabbing or holding. */
  hand: Hand;
  /** One per `board.vehicles`, same order. */
  vehicles: VehicleState[];
  /** Seconds of simulated time. */
  time: number;
}

export function createWorld(board: BoardData): World {
  const lanes = buildLanes(board);
  return {
    board,
    colliders: board.buildings,
    lanes,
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
    hand: createHand(),
    vehicles: createVehicles(board, lanes),
    time: 0,
  };
}

export function stepWorld(world: World, cmd: Command, dt: number): World {
  const time = world.time + dt;
  const robot = stepRobot(
    world.robot,
    cmd,
    dt,
    world.colliders,
    world.board.bounds,
    holdSpeedScale(world.hand, world.board),
  );
  const actors = [{ position: robot.position, y: robot.y, radius: ROBOT.radius }];
  const carried = stepCarry(world.hand, world.vehicles, robot, cmd, world.board, time);
  return {
    ...world,
    time,
    robot,
    hand: carried.hand,
    vehicles: stepVehicles(
      stepTraffic(
        stepFlights(carried.vehicles, world.board, world.colliders, time),
        world.board,
        world.lanes,
        actors,
        time,
        dt,
      ),
      world.board,
      world.lanes,
      actors,
      time,
    ),
  };
}
