function makeEdge(a, b) {
  const [ax, ay] = a.split(",").map(Number);
  const [bx, by] = b.split(",").map(Number);
  const comparison = ay - by || ax - bx;
  return comparison <= 0 ? `${a}|${b}` : `${b}|${a}`;
}
function makeLine(startX, endX, y) {
  const edges = [];
  for (let x = startX; x < endX; x++) {
    edges.push(makeEdge(`${x},${y}`, `${x + 1},${y}`));
  }
  return edges;
}
const MAIN_LINE = [
  ...makeLine(0, 4, 3),
  ...makeLine(5, 10, 3)
];
export const STAGES = [
  {
    id: 1,
    number: "01",
    name: "交換設備を建設せよ",
    description: "途切れた本線をつなぎ、列車交換用の線路を建設しよう。",
    budget: 24,
    costs: {
      straight: 1,
      diagonal: 2,
      turnout: 3,
      signal: 2,
      platform: 3
    },
    baseEdges: MAIN_LINE,
    stations: [
      { id: "west", name: "西駅", node: "0,3", type: "terminal" },
      { id: "east", name: "東駅", node: "10,3", type: "terminal" }
    ],
    trains: [
      { id: "A", label: "列車A", startEdge: ["0,3", "1,3"], target: "10,3" },
      { id: "B", label: "列車B", startEdge: ["10,3", "9,3"], target: "0,3" }
    ],
    stopTicks: 6
  },
  {
    id: 2,
    number: "02",
    name: "途中駅と3本の列車",
    description: "途中駅にホームを設置し、3本の列車を安全に運行しよう。",
    budget: 30,
    costs: {
      straight: 1,
      diagonal: 2,
      turnout: 3,
      signal: 2,
      platform: 3
    },
    baseEdges: [
      ...MAIN_LINE,
      makeEdge("6,2", "7,2"),
      makeEdge("5,3", "6,2")
    ],
    stations: [
      { id: "west", name: "西駅", node: "0,3", type: "terminal" },
      { id: "east", name: "東駅", node: "10,3", type: "terminal" },
      { id: "middle", name: "中駅", node: "5,3", type: "intermediate" }
    ],
    trains: [
      {
        id: "A",
        label: "列車A",
        startEdge: ["0,3", "1,3"],
        target: "10,3"
      },
      {
        id: "B",
        label: "列車B",
        startEdge: ["10,3", "9,3"],
        target: "0,3"
      },
      {
        id: "C",
        label: "区間列車C",
        startEdge: ["7,2", "6,2"],
        target: "0,3",
        viaStations: ["middle"],
        routeGuide: "Cは7,2から6,2へ向かって出発します。既設の斜め線路6,2→5,3を通って中駅に合流します。4,3と5,3の間に線路を敷き、その区間に中駅ホームを設置してください。折り返しは不要です。"
      }
    ],
    stopTicks: 6
  }
];
export function getStage(stageId) {
  return STAGES.find(stage => stage.id === stageId) ?? STAGES[0];
}
export function getNextStage(stageId) {
  const index = STAGES.findIndex(stage => stage.id === stageId);
  return index === -1 ? null : STAGES[index + 1] ?? null;
}