function makeEdge(a, b) {
  const [ax, ay] = a.split(",").map(Number);
  const [bx, by] = b.split(",").map(Number);
  return ay - by || ax - bx <= 0
    ? `${a}|${b}`
    : `${b}|${a}`;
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

const LOOP_PATH = [
  "2,3",
  "3,2",
  "4,2",
  "5,2",
  "6,2",
  "7,2",
  "8,3"
];

const LOOP_EDGES = [];
for (let i = 0; i < LOOP_PATH.length - 1; i++) {
  LOOP_EDGES.push(makeEdge(LOOP_PATH[i], LOOP_PATH[i + 1]));
}

export const STAGES = [
  {
    id: 1,
    number: "01",
    name: "交換設備を建設せよ",
    description: "途切れた本線をつなぎ、列車交換用の線路を建設しよう。",
    limits: {
      trackSegments: 7,
      turnouts: 2,
      signals: 4
    },
    baseEdges: MAIN_LINE,
    requiredEdges: [
      makeEdge("4,3", "5,3"),
      ...LOOP_EDGES
    ],
    stations: [
      {
        id: "west",
        name: "西駅",
        node: "0,3",
        type: "terminal",
        platformEdges: [makeEdge("0,3", "1,3")]
      },
      {
        id: "east",
        name: "東駅",
        node: "10,3",
        type: "terminal",
        platformEdges: [makeEdge("9,3", "10,3")]
      }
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
      }
    ],
    stopTicks: 6
  },
  {
    id: 2,
    number: "02",
    name: "途中駅と3本の列車",
    description: "途中駅を備えた交換設備を建設し、3本の列車を安全に運行しよう。",
    limits: {
      trackSegments: 7,
      turnouts: 2,
      signals: 6
    },
    baseEdges: MAIN_LINE,
    requiredEdges: [
      makeEdge("4,3", "5,3"),
      ...LOOP_EDGES
    ],
    stations: [
      {
        id: "west",
        name: "西駅",
        node: "0,3",
        type: "terminal",
        platformEdges: [makeEdge("0,3", "1,3")]
      },
      {
        id: "east",
        name: "東駅",
        node: "10,3",
        type: "terminal",
        platformEdges: [makeEdge("9,3", "10,3")]
      },
      {
        id: "middle",
        name: "中駅",
        node: "5,2",
        type: "intermediate",
        platformEdges: [makeEdge("4,2", "5,2")]
      }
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
        startEdge: ["4,2", "5,2"],
        target: "10,3",
        delayTicks: 5,
        visitedStops: ["middle"]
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