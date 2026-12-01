import { edgeKey, nodeId } from "./track.js";

export const GRID = {
  columns: 11,
  rows: 7,
  spacing: 52,
  offsetX: 40,
  offsetY: 30
};

export const SWITCH_NODES = {
  left: "2,3",
  right: "8,3"
};

export function createInitialState(stage) {
  const edges = [];

  for (let x = 0; x < GRID.columns - 1; x++) {
    edges.push(edgeKey(nodeId(x, 3), nodeId(x + 1, 3)));
  }

  return {
    stageId: stage.id,
    phase: "build",
    edges,
    addedEdges: [],
    signals: [],
    switches: {
      [SWITCH_NODES.left]: "main",
      [SWITCH_NODES.right]: "branch"
    },
    trains: [],
    selectedNode: null,
    activeTool: "track",
    running: false,
    elapsedTicks: 0,
    waitCount: 0,
    collisionCount: 0,
    result: null,
    message: "線路を敷設するには、隣り合う2つの点を順番にタップしてください。"
  };
}