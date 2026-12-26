export const TRAIN_TYPES = {
  local: { label: "普通", short: "普", color: "#668b79", speed: 1, dwell: 1 },
  rapid: { label: "快速", short: "快", color: "#c28b46", speed: 1.25, dwell: 1 },
  express: { label: "特急", short: "特", color: "#b56552", speed: 1.8, dwell: 2 },
  freight: { label: "貨物", short: "貨", color: "#687b91", speed: 0.72, dwell: 1 }
};

export const SCENARIOS = {
  bantan: {
    id: "bantan",
    name: "播但線",
    sectionName: "寺前〜和田山",
    lineType: "single",
    lineTypeLabel: "単線",
    description: "非電化単線区間。列車交換と閉そく区間の進路整理が中心です。",
    directionPositive: "和田山方面",
    directionNegative: "寺前方面",
    stations: [
      { id: "teramae", name: "寺前", km: 0.0, exchange: true },
      { id: "hase", name: "長谷", km: 4.3, exchange: false },
      { id: "ikuno", name: "生野", km: 9.6, exchange: true },
      { id: "nii", name: "新井", km: 15.1, exchange: true },
      { id: "aokura", name: "青倉", km: 17.6, exchange: false },
      { id: "takeda", name: "竹田", km: 22.1, exchange: true },
      { id: "wadayama", name: "和田山", km: 25.7, exchange: true }
    ],
    sectionMinutes: [5, 7, 7, 4, 6, 5],
    timetable: [
      { id: "832D", number: "832D", name: "寺前発・普通", kind: "local", origin: 0, destination: 6, departure: 360, stops: [0,1,2,3,4,5,6] },
      { id: "1D", number: "1D", name: "はまかぜ1号", kind: "express", origin: 6, destination: 0, departure: 364, stops: [6,2,0] },
      { id: "834D", number: "834D", name: "和田山発・普通", kind: "local", origin: 6, destination: 0, departure: 377, stops: [6,5,4,3,2,1,0] },
      { id: "3D", number: "3D", name: "はまかぜ3号", kind: "express", origin: 0, destination: 6, departure: 390, stops: [0,2,6] }
    ],
    sourceNote: "駅名と区間設定は播但線の寺前〜和田山を参考にしています。構内の交換線配置は初期版のゲーム用簡略モデルです。"
  },
  chuo: {
    id: "chuo",
    name: "中央本線",
    sectionName: "高尾〜大月",
    lineType: "double",
    lineTypeLabel: "複線",
    description: "山岳区間の複線。上下線を分けて、普通列車と特急列車の運行を整理します。",
    directionPositive: "大月方面",
    directionNegative: "高尾方面",
    stations: [
      { id: "takao", name: "高尾", km: 0.0, exchange: true },
      { id: "sagamiko", name: "相模湖", km: 9.5, exchange: true },
      { id: "fujino", name: "藤野", km: 14.6, exchange: false },
      { id: "uenohara", name: "上野原", km: 22.1, exchange: true },
      { id: "shiotsu", name: "四方津", km: 28.1, exchange: false },
      { id: "yanagawa", name: "梁川", km: 33.0, exchange: false },
      { id: "torisawa", name: "鳥沢", km: 37.2, exchange: false },
      { id: "saruhashi", name: "猿橋", km: 42.8, exchange: false },
      { id: "otsuki", name: "大月", km: 48.5, exchange: true }
    ],
    sectionMinutes: [7, 4, 5, 5, 4, 4, 5, 5],
    timetable: [
      { id: "431M", number: "431M", name: "高尾発・普通", kind: "local", origin: 0, destination: 8, departure: 360, stops: [0,1,2,3,4,5,6,7,8] },
      { id: "5M", number: "5M", name: "あずさ5号", kind: "express", origin: 8, destination: 0, departure: 362, stops: [8,0] },
      { id: "433M", number: "433M", name: "大月発・普通", kind: "local", origin: 8, destination: 0, departure: 371, stops: [8,7,6,5,4,3,2,1,0] },
      { id: "7M", number: "7M", name: "あずさ7号", kind: "express", origin: 0, destination: 8, departure: 374, stops: [0,8] }
    ],
    sourceNote: "駅名と区間設定は中央本線の高尾〜大月を参考にしています。駅構内の待避・側線は初期版のゲーム用簡略モデルです。"
  }
};

export function getScenario(id) {
  return SCENARIOS[id] || SCENARIOS.bantan;
}
