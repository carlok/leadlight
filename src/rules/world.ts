/** Room size, in world units. x runs west to east, y runs south from the north wall, z is up. */
export const ROOM_W = 16;
export const ROOM_D = 9;
export const WALL_H = 6;
/** The figure's foot point stays this far from the room edges. */
export const MARGIN = 0.3;

export const WALK_SPEED = 3; // units per second
export const SUN_RATE = 1 / 12; // of t, per second

/** The empty roundel on the north wall, above goal.x. */
export const ROUNDEL_Z = 4;
export const ROUNDEL_R = 0.7;

/** The stage, in screen units with Y down. */
export const STAGE_W = 16;
export const STAGE_H = 9.15;
export const HORIZON = 4.2; // Screen Y where the floor meets the wall.
export const Y_PER_Y = 0.55;
export const Y_PER_Z = 0.7;

export const screenY = (y: number, z = 0): number => HORIZON + Y_PER_Y * y - Y_PER_Z * z;
export const floorY = (Y: number): number => (Y - HORIZON) / Y_PER_Y;
