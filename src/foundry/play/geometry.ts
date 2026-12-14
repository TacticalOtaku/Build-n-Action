// Canvas geometry that never throws. Foundry v14 assigns Token#shape only
// while a placeable is drawn, so undrawn placeables simply contain nothing (v1 canvas-shapes.mjs).

import { listOf, read } from "../../runtime/facts/read";

export interface Point {
  x: number;
  y: number;
}

/** The token that represents an actor on the canvas (its own token, else its first active token). */
export function actorToken(actor: FoundryDocument): TokenPlaceable | null {
  const own = read(actor, "token.object");
  if (own) return own as TokenPlaceable;
  const getActiveTokens = read(actor, "getActiveTokens");
  if (typeof getActiveTokens !== "function") return null;
  return (listOf(getActiveTokens.call(actor))[0] as TokenPlaceable | undefined) ?? null;
}

function tokenShape(token: TokenPlaceable): ShapeLike | null {
  if (typeof token.getShape === "function") return token.getShape() ?? null;
  return token.shape ?? null;
}

/** The centre of every grid space a token covers. */
export function tokenCenters(token: TokenPlaceable): Point[] {
  const shape = tokenShape(token);
  if (!shape || !canvas.ready) return [];
  const grid = canvas.grid;
  const [i0, j0, i1, j1] = grid.getOffsetRange(token.bounds);
  const gridless = grid.type === CONST.GRID_TYPES.GRIDLESS;
  const delta = gridless ? canvas.dimensions.size : 1;
  const offset = gridless ? canvas.dimensions.size / 2 : 0;
  const points: Point[] = [];
  for (let i = i0; i < i1; i += delta) {
    for (let j = j0; j < j1; j += delta) {
      const point = grid.getCenterPoint({ i: i + offset, j: j + offset });
      if (shape.contains(point.x - token.document.x, point.y - token.document.y)) points.push(point);
    }
  }
  return points;
}

/** The area an aura of `range` feet around `source` covers, limited by walls per requirement; null for none or infinite. */
export function auraShape(
  source: TokenPlaceable,
  range: number,
  require: readonly string[],
  pad: boolean,
): ShapeLike | null {
  if (!canvas.ready || range <= 0) return null;
  let radius = range;
  if (pad) radius += canvas.grid.distance * Math.max(source.document.width, source.document.height) * 0.5;
  const center = source.center;
  let shape: ShapeLike = new PIXI.Polygon(canvas.grid.getCircle(center, radius));
  for (const type of require) {
    // Sight polygons stop at darkness sources by default (v14 edgeTypes); "includeDarkness" is deprecated.
    shape = foundry.canvas.geometry.ClockwiseSweepPolygon.create(center, {
      type,
      debug: false,
      useThreshold: type !== "move",
      boundaryShapes: [shape],
    });
  }
  return shape;
}

/** O(1) axis-aligned bounding-box pre-check before building PIXI / sweep polygons. */
function outOfAuraBounds(
  source: TokenPlaceable,
  roller: TokenPlaceable,
  range: number,
  pad: boolean,
): boolean {
  if (!canvas.ready || range <= 0) return true;
  const gridDist = canvas.grid?.distance;
  const gridSize = canvas.dimensions?.size;
  if (!gridDist || !gridSize || !source.center || !roller.center) return false;
  const radius = range + (pad ? gridDist * Math.max(source.document.width, source.document.height) * 0.5 : 0);
  // 1.2x margin covers hex grid elongation (2/sqrt(3) ~= 1.155) plus a full grid cell for center snapping.
  const auraPx = (radius / gridDist) * gridSize * 1.2;
  const rollerHalfPx = Math.max(roller.document.width, roller.document.height) * 0.5 * gridSize;
  const limit = auraPx + rollerHalfPx + gridSize;
  return (
    Math.abs(roller.center.x - source.center.x) > limit || Math.abs(roller.center.y - source.center.y) > limit
  );
}

/**
 * Whether `roller` stands within `range` feet of `source` (-1 = anywhere), limited by walls for each
 * requirement ("sight", "move", "sound", "light"), as v1's TokenAura.
 */
export function withinAura(
  source: TokenPlaceable,
  roller: TokenPlaceable,
  range: number,
  require: readonly string[],
  pad: boolean,
): boolean {
  if (range === -1) return true;
  if (outOfAuraBounds(source, roller, range, pad)) return false;
  const shape = auraShape(source, range, require, pad);
  return !!shape && tokenCenters(roller).some((point) => shape.contains(point.x, point.y));
}
