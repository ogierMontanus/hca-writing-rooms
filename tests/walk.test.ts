import { expect, test } from "vitest";
import { Ground, type Spot } from "../src/rooms/walk";

// A room of 4 × 5 m with a table in the middle and a cupboard that shuts off the corner at 4,5
const ground = new Ground(4, 5, [{ x0: 1.2, z0: 2, x1: 2.8, z1: 3 }, { x0: 3, z0: 4, x1: 4, z1: 4.2 }, { x0: 3, z0: 4, x1: 3.2, z1: 5 }]);
const legs = (from: Spot, way: Spot[]) => way.map((p, i) => [i ? way[i - 1]! : from, p] as const);

test("walls and furniture take up room", () => {
  expect(ground.free([.5, .5])).toBe(true);
  expect(ground.free([.1, .5])).toBe(false);
  expect(ground.free([2, 2.5])).toBe(false);
  expect(ground.free([2, 1.85])).toBe(false);
  expect(ground.free([2, 1.75])).toBe(true);
});
test("a step stops at the wall and slides along it", () => {
  expect(ground.step([.25, 1], -.1, 0)).toEqual([.25, 1]);
  expect(ground.step([.25, 1], -.1, .1)).toEqual([.25, 1.1]);
});
test("a way leads round the table and never through it", () => {
  const from: Spot = [2, 1.5], way = ground.path(from, [2, 3.6]);
  expect(way.at(-1)).toEqual([2, 3.6]);
  expect(way.length).toBeGreaterThan(1);
  for (const [a, b] of legs(from, way)) for (let t = 0; t <= 1; t += .02) expect(ground.free([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], .17)).toBe(true);
});
test("open floor is crossed in one straight line", () => { expect(ground.path([.5, .5], [3.5, 1.4])).toEqual([[3.5, 1.4]]); });
test("a spot that cannot be reached gives the nearest one that can", () => {
  const end = ground.path([.5, .5], [3.6, 4.6]).at(-1)!;
  expect(ground.free(end)).toBe(true);
  expect(end[0] < 3 || end[1] < 4).toBe(true);
});
test("a full room has no way", () => { expect(new Ground(1, 1, [{ x0: 0, z0: 0, x1: 1, z1: 1 }]).path([.5, .5], [.2, .2])).toEqual([]); });
