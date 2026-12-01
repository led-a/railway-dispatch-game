export const STAGES = [
  {
    id: 1,
    number: "01",
    name: "交換設備を建設せよ",
    description: "単線区間に列車交換用の設備を建設し、反対方向の列車を安全に運行させよう。",
    limits: {
      trackSegments: 10,
      turnouts: 2,
      signals: 4
    },
    trains: [
      {
        id: "A",
        label: "列車A",
        start: "0,3",
        target: "10,3"
      },
      {
        id: "B",
        label: "列車B",
        start: "10,3",
        target: "0,3"
      }
    ]
  },
  {
    id: 2,
    number: "02",
    name: "区間列車を含む3本を運行せよ",
    description: "東西を結ぶ2本の列車に加え、途中駅に停車する区間列車Cも運行する。列車同士が衝突しないように配線と信号を工夫しよう。",
    limits: {
      trackSegments: 12,
      turnouts: 3,
      signals: 6
    },
    trains: [
      {
        id: "A",
        label: "列車A",
        start: "0,3",
        target: "10,3"
      },
      {
        id: "B",
        label: "列車B",
        start: "10,3",
        target: "0,3"
      },
      {
        id: "C",
        label: "区間列車C",
        start: "7,3",
        target: "4,3"
      }
    ]
  }
];

export function getStage(stageId) {
  const stage = STAGES.find(item => item.id === stageId);
  return stage ?? STAGES[0];
}

export function getNextStage(stageId) {
  const index = STAGES.findIndex(item => item.id === stageId);

  if (index === -1) return null;

  return STAGES[index + 1] ?? null;
}