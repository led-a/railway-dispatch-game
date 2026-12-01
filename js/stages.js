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
    requiredSignals: 2
  }
];

export function getStage(stageId) {
  const stage = STAGES.find(item => item.id === stageId);
  return stage ?? STAGES[0];
}