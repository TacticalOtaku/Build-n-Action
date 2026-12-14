import type { FitViewOptions } from "@xyflow/react";

const TOOLBAR_ROOM = 72;
const SIDE_ROOM = 48;
const NARROW_SIDE_ROOM = 24;
/** Height the graph keeps at the least; below it the stage is too short (or still opening) for fixed room. */
const MIN_GRAPH = 120;

/**
 * How to fit the graph on the stage: keep the toolbar's strip at the top free and even side/bottom margin.
 * Allows zooming out to the canvas minimum (0.3) so multi-column graphs stay unclipped on narrower panes.
 */
export function fitOptions(stage: HTMLElement | null, extra: Partial<FitViewOptions> = {}): FitViewOptions {
  const width = stage?.clientWidth ?? 0;
  const height = stage?.clientHeight ?? 0;
  const side = width > 0 && width < 640 ? NARROW_SIDE_ROOM : SIDE_ROOM;
  const padding =
    height < TOOLBAR_ROOM + side + MIN_GRAPH
      ? ({ top: "14%", right: "6%", bottom: "10%", left: "6%" } as const)
      : ({
          top: `${TOOLBAR_ROOM}px`,
          right: `${side}px`,
          bottom: `${side}px`,
          left: `${side}px`,
        } as const);
  return { padding, maxZoom: 1, minZoom: 0.3, ...extra };
}
