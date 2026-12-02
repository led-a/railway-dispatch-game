export const GRID = {
  columns: 11,
  rows: 7,
  spacing: 52,
  offsetX: 40,
  offsetY: 30
};

function normalizeEdge(a, b) {
  const [ax, ay] = a.split(",").map(Number);
  const [bx, by] = b.split(",").map(Number);
  return ay - by || ax - bx <= 0
    ? `${a}|${b}`
    : `${b}|${a}`;
}

export function createInitialState(stage) {
  return {
    stageId: stage.id,
    phase: "build",
    edges: [...stage.baseEdges],
    baseEdges: [...stage.baseEdges],
    addedEdges: [],
    signals: [],
    switches: {},
    stations: stage.stations.map(station => ({
      ...station,
      platformEdges: [...station.platformEdges]
    })),
    trains: [],
    selectedNode: null,
    activeTool: "track",
    running: false,
    elapsedTicks: 0,
    waitCount: 0,
    collisionCount: 0,
    result: null,
    message: "線路を敷設して、途切れた区間をつなぎましょう。"
  };
}