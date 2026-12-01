function nodeId(x, y) {
  return `${x},${y}`;
}
function edgeKey(a, b) {
  const first = a.split(",").map(Number);
  const second = b.split(",").map(Number);
  return first[1] - second[1] || first[0] - second[0] <= 0
    ? `${a}|${b}`
    : `${b}|${a}`;
}
export const GRID = {
  columns: 11,
  rows: 7,
  spacing: 52,
  offsetX: 40,
  offsetY: 30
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
    switches: {},
    trains: [],
    selectedNode: null,
    activeTool: "track",
    running: false,
    elapsedTicks: 0,
    waitCount: 0,
    collisionCount: 0,
    result: null,
    message: "同じ横列または縦列にある2点を順番にタップして線路を敷設してください。"
  };
}