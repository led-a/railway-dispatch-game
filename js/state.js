export const GRID = {
  columns: 15,
  rows: 7,
  spacing: 52,
  offsetX: 40,
  offsetY: 30
};
function createSwitchSettings(edges) {
  const neighbors = new Map();
  for (const edge of edges) {
    const [a, b] = edge.split("|");
    if (!neighbors.has(a)) neighbors.set(a, []);
    if (!neighbors.has(b)) neighbors.set(b, []);
    neighbors.get(a).push(b);
    neighbors.get(b).push(a);
  }
  const switches = {};
  for (const [node, connected] of neighbors) {
    if (connected.length !== 3) continue;
    const [x, y] = node.split(",").map(Number);
    const diagonalCount = connected.filter(next => {
      const [nx, ny] = next.split(",").map(Number);
      return Math.abs(nx - x) === 1 && Math.abs(ny - y) === 1;
    }).length;
    if (diagonalCount === 1) switches[node] = "main";
  }
  return switches;
}
export function createInitialState(stage) {
  const baseEdges = [...stage.baseEdges];
  const switches = createSwitchSettings(baseEdges);
  Object.assign(switches, stage.initialSwitches ?? {});
  return {
    stageId: stage.id,
    phase: "build",
    edges: [...baseEdges],
    baseEdges,
    addedEdges: [],
    signals: [],
    switches,
    stations: stage.stations.map(station => ({ ...station })),
    platforms: [],
    trains: [],
    selectedNode: null,
    activeTool: "track",
    running: false,
    elapsedTicks: 0,
    waitCount: 0,
    collisionCount: 0,
    result: null,
    selectedTrainId: null,
    selectedEquipment: null,
    message: "線路を敷設して、途切れた区間をつなぎましょう。"
  };
}