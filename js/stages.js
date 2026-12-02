function makeEdge(a, b) {
  const [ax, ay] = a.split(",").map(Number);
  const [bx, by] = b.split(",").map(Number);
  const comparison = ay - by || ax - bx;
  return comparison <= 0 ? `${a}|${b}` : `${b}|${a}`;
}
function makeLine(startX, endX, y) {
  const edges = [];
  for (let x = startX; x < endX; x++) edges.push(makeEdge(`${x},${y}`, `${x + 1},${y}`));
  return edges;
}
function shiftNode(node, offset = 2) {
  const [x, y] = node.split(",").map(Number);
  return `${x + offset},${y}`;
}
function shiftEdge(edge, offset = 2) {
  const [a, b] = edge.split("|");
  return makeEdge(shiftNode(a, offset), shiftNode(b, offset));
}
const DOUBLE_TRACK_BASE = [
  ...makeLine(0, 5, 2),
  ...makeLine(8, 14, 2),
  ...makeLine(0, 5, 4),
  ...makeLine(8, 14, 4)
];
const DOUBLE_TRACK_FULL = [
  ...makeLine(0, 14, 2),
  ...makeLine(0, 14, 4)
];
const LEGACY_MAIN_LINE = [
  ...makeLine(2, 4, 3),
  ...makeLine(10, 12, 3)
];
export const STAGES = [
  {
    id: 1,
    number: "01",
    name: "複線の基本",
    description: "上り線と下り線をそれぞれつなぎ、2本の列車を別々の線路で走らせよう。",
    budget: 18,
    costs: { straight: 1, diagonal: 2, turnout: 2, signal: 2, platform: 3 },
    baseEdges: DOUBLE_TRACK_BASE,
    stations: [
      { id: "westUpper", name: "西駅・上り", node: "0,2", type: "terminal", requiredPlatforms: 1 },
      { id: "westLower", name: "西駅・下り", node: "0,4", type: "terminal", requiredPlatforms: 1 },
      { id: "eastUpper", name: "東駅・上り", node: "14,2", type: "terminal", requiredPlatforms: 1 },
      { id: "eastLower", name: "東駅・下り", node: "14,4", type: "terminal", requiredPlatforms: 1 }
    ],
    trains: [
      { id: "A", label: "上り列車A", startEdge: ["0,2", "1,2"], target: "14,2" },
      { id: "B", label: "下り列車B", startEdge: ["14,4", "13,4"], target: "0,4" }
    ],
    hint: "Aは上側、Bは下側の線路を進みます。2本の線路の中央にある切れ目を、それぞれつないでみましょう。駅のホームは到着する線路側に設置します。",
    stopTicks: 6
  },
  {
    id: 2,
    number: "02",
    name: "複線と渡り線",
    description: "途中駅を経由する列車を設定し、分岐器を使って上段から下段へ渡そう。",
    budget: 30,
    costs: { straight: 1, diagonal: 2, turnout: 2, signal: 2, platform: 3 },
    baseEdges: [
      ...DOUBLE_TRACK_FULL,
      makeEdge("6,2", "7,3"),
      makeEdge("7,3", "8,4")
    ],
    stations: [
      { id: "west", name: "西駅", node: "0,2", type: "terminal", requiredPlatforms: 1 },
      { id: "eastUpper", name: "東駅・上り", node: "14,2", type: "terminal", requiredPlatforms: 1 },
      { id: "eastLower", name: "東駅・下り", node: "14,4", type: "terminal", requiredPlatforms: 1 },
      { id: "middle", name: "中駅", node: "7,3", type: "intermediate", requiredPlatforms: 1 }
    ],
    trains: [
      { id: "A", label: "直通列車A", startEdge: ["0,2", "1,2"], target: "14,4", viaStations: ["middle"] },
      { id: "B", label: "快速列車B", startEdge: ["10,2", "11,2"], target: "14,2" }
    ],
    hint: "Aは6,2の分岐器を分岐側にして中駅へ入り、8,4から下段へ戻ります。Bは上段を直進するため、東駅には別々のホームが必要です。",
    stopTicks: 6
  },
  {
    id: 3,
    number: "03",
    name: "単線区間の信号制御",
    description: "左右の側線から本線へ合流する列車A・Bを、中央の単線区間で正面衝突させずに運行しよう。Cは独立した上段の線路を走る。",
    budget: 30,
    costs: { straight: 1, diagonal: 2, turnout: 2, signal: 2, platform: 3 },
    baseEdges: [
      ...makeLine(0, 14, 3),
      ...makeLine(1, 5, 2),
      makeEdge("4,3", "3,2"),
      ...makeLine(9, 13, 4),
      makeEdge("10,3", "11,4"),
      ...makeLine(0, 14, 0)
    ],
    initialSwitches: {
      "4,3": "branch",
      "10,3": "branch"
    },
    stations: [
      { id: "westMain", name: "西駅・本線", node: "0,3", type: "terminal", requiredPlatforms: 1 },
      { id: "eastMain", name: "東駅・本線", node: "14,3", type: "terminal", requiredPlatforms: 1 },
      { id: "westSiding", name: "西側線駅", node: "1,2", type: "terminal", requiredPlatforms: 1 },
      { id: "eastSiding", name: "東側線駅", node: "13,4", type: "terminal", requiredPlatforms: 1 },
      { id: "westLocal", name: "区間線・西駅", node: "0,0", type: "terminal", requiredPlatforms: 1 },
      { id: "eastLocal", name: "区間線・東駅", node: "14,0", type: "terminal", requiredPlatforms: 1 }
    ],
    trains: [
      {
        id: "A",
        label: "西行列車A",
        startEdge: ["13,4", "12,4"],
        target: "0,3",
        targetPlatformEdge: makeEdge("0,3", "1,3")
      },
      {
        id: "B",
        label: "東行列車B",
        startEdge: ["1,2", "2,2"],
        target: "14,3",
        targetPlatformEdge: makeEdge("13,3", "14,3")
      },
      {
        id: "C",
        label: "区間列車C",
        startEdge: ["14,0", "13,0"],
        target: "0,0",
        targetPlatformEdge: makeEdge("0,0", "1,0")
      }
    ],
    signalRequirement: {
      zoneEdges: makeLine(4, 10, 3),
      directions: ["east", "west"]
    },
    hint: "Aは右側の側線から本線に合流して西駅へ、Bは左側の側線から本線に合流して東駅へ向かいます。中央の単線区間ではA・Bが向かい合うため、分岐器の間の好きな位置に東向き・西向きの信号機を設置し、片方向ずつ進行させましょう。Cは上段の独立した線路を走ります。分岐器は側線から本線へ合流できるよう、最初から分岐側に設定されています。",
    stopTicks: 6
  },
  {
    id: 4,
    number: "04",
    name: "交換設備を建設せよ",
    description: "途切れた本線をつなぎ、列車交換用の線路を建設しよう。",
    budget: 30,
    costs: { straight: 1, diagonal: 2, turnout: 2, signal: 2, platform: 3 },
    baseEdges: LEGACY_MAIN_LINE,
    stations: [
      { id: "west", name: "西駅", node: "2,3", type: "terminal", requiredPlatforms: 1 },
      { id: "east", name: "東駅", node: "12,3", type: "terminal", requiredPlatforms: 1 }
    ],
    trains: [
      { id: "A", label: "列車A", startEdge: ["2,3", "3,3"], target: "12,3" },
      { id: "B", label: "列車B", startEdge: ["12,3", "11,3"], target: "2,3" }
    ],
    sampleEdges: [
      makeEdge("4,3", "5,2"), ...makeLine(5, 9, 2), makeEdge("9,2", "10,3"), makeEdge("6,3", "7,3")
    ],
    hint: "AとBは同じ本線を反対方向に進みます。途中に待避できる線路を作り、分岐器と信号機で進入する順番を調整しましょう。",
    stopTicks: 6
  },
  {
    id: 5,
    number: "05",
    name: "途中駅と3本の列車",
    description: "途中駅を経由する列車を含む3本を運行し、同じ駅の複数ホームを使い分けよう。",
    budget: 38,
    costs: { straight: 1, diagonal: 2, turnout: 2, signal: 2, platform: 3 },
    baseEdges: [
      ...LEGACY_MAIN_LINE,
      ...makeLine(8, 11, 2),
      makeEdge("8,2", "7,1"),
      makeEdge("7,1", "6,2"),
      ...makeLine(3, 6, 2),
      makeEdge("2,3", "3,2")
    ],
    stations: [
      { id: "west", name: "西駅", node: "2,3", type: "terminal", requiredPlatforms: 2 },
      { id: "east", name: "東駅", node: "12,3", type: "terminal", requiredPlatforms: 1 },
      { id: "middle", name: "中駅", node: "7,1", type: "intermediate", requiredPlatforms: 1 }
    ],
    trains: [
      { id: "A", label: "列車A", startEdge: ["2,3", "3,3"], target: "12,3" },
      { id: "B", label: "列車B", startEdge: ["12,3", "11,3"], target: "2,3" },
      { id: "C", label: "区間列車C", startEdge: ["11,2", "10,2"], target: "2,3", viaStations: ["middle"] }
    ],
    hint: "西駅にはBとCが到着するため、別々のホームが2つ必要です。Cは8,2の分岐器を分岐側にして中駅へ入り、停車後は上側の別ルートで西駅へ向かいます。AとBは本線で正面から向かい合うため、待避線を建設して交換できるようにしましょう。",
    stopTicks: 6
  },
  {
    id: 6,
    number: "06",
    name: "二つの支線と4本の列車",
    description: "本線から北・南の支線へ列車を振り分け、4本を安全に運行しよう。",
    budget: 46,
    costs: { straight: 1, diagonal: 2, turnout: 2, signal: 2, platform: 3 },
    baseEdges: [
      ...LEGACY_MAIN_LINE,
      makeEdge("5,3", "6,2"),
      ...makeLine(6, 9, 2),
      makeEdge("9,2", "10,1"),
      makeEdge("9,3", "8,4"),
      ...makeLine(4, 8, 4),
      makeEdge("4,4", "3,5")
    ],
    stations: [
      { id: "west", name: "西駅", node: "2,3", type: "terminal", requiredPlatforms: 1 },
      { id: "east", name: "東駅", node: "12,3", type: "terminal", requiredPlatforms: 1 },
      { id: "north", name: "北駅", node: "10,1", type: "terminal", requiredPlatforms: 1 },
      { id: "south", name: "南駅", node: "3,5", type: "terminal", requiredPlatforms: 1 }
    ],
    trains: [
      { id: "A", label: "北方面列車A", startEdge: ["2,3", "3,3"], target: "10,1" },
      { id: "B", label: "南方面列車B", startEdge: ["12,3", "11,3"], target: "3,5" },
      { id: "C", label: "東行列車C", startEdge: ["3,3", "4,3"], target: "12,3" },
      { id: "D", label: "西行列車D", startEdge: ["11,3", "10,3"], target: "2,3" }
    ],
    requiredSignals: [makeEdge("7,3", "8,3")],
    hint: "Aは西側、Bは東側の分岐器から支線へ向かいます。CとDは本線を反対方向に走るため、待避線を作り、信号機は同じ区間を2回タップして両方向に設置しましょう。列車の順番を考えて進行信号を切り替えてください。",
    stopTicks:  6
  }
];
export function getStage(stageId) {
  return STAGES.find(stage => stage.id === stageId) ?? STAGES[0];
}
export function getNextStage(stageId) {
  const index = STAGES.findIndex(stage => stage.id === stageId);
  return index === -1 ? null : STAGES[index + 1] ?? null;
}