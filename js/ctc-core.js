import { TRAIN_TYPES } from "./ctc-data.js";

export function formatClock(minutes) {
  const safe = Math.max(0, Number(minutes) || 0);
  const hours = Math.floor(safe / 60) % 24;
  const mins = safe % 60;
  return String(hours).padStart(2, "0") + ":" + String(mins).padStart(2, "0");
}

export function getBlockId(scenario, fromIndex, toIndex) {
  const low = Math.min(fromIndex, toIndex);
  const high = Math.max(fromIndex, toIndex);
  if (scenario.lineType === "single") return "S-" + low + "-" + high;
  const direction = toIndex > fromIndex ? "down" : "up";
  return "D-" + direction + "-" + low + "-" + high;
}

function isStationOccupied(state, stationIndex, platform, exceptId) {
  return state.trains.some(function (train) {
    return train.id !== exceptId &&
      (train.status === "station" || train.status === "dwell" || train.status === "queue") &&
      train.currentIndex === stationIndex &&
      train.platform === platform;
  });
}

function logEvent(state, message, type) {
  state.logs.unshift({
    time: formatClock(state.clock),
    message: message,
    type: type || "normal"
  });
  state.logs = state.logs.slice(0, 7);
  state.message = message;
  state.messageType = type || "normal";
}

function activateDueTrains(state) {
  state.trains.forEach(function (train) {
    if (train.status !== "scheduled" || state.clock < train.departure) return;
    const station = train.origin;
    let platform = "main";
    if (isStationOccupied(state, station, platform, train.id) && state.scenario.stations[station].exchange &&
        !isStationOccupied(state, station, "loop", train.id)) {
      platform = "loop";
    }
    train.currentIndex = station;
    train.platform = platform;
    train.nextPlatform = "main";
    train.status = "station";
    train.readyAt = state.clock;
    logEvent(state, train.number + " " + train.name + " が" + state.scenario.stations[station].name + "に出発待機。", "normal");
  });
}

export function createInitialState(scenario) {
  const state = {
    scenario: scenario,
    clock: 360,
    running: false,
    speed: 1,
    selectedTrainId: null,
    trains: scenario.timetable.map(function (entry) {
      return {
        id: entry.id,
        number: entry.number,
        name: entry.name,
        kind: entry.kind,
        origin: entry.origin,
        destination: entry.destination,
        direction: entry.destination > entry.origin ? 1 : -1,
        departure: entry.departure,
        stops: entry.stops.slice(),
        currentIndex: null,
        nextIndex: null,
        nextPlatform: "main",
        platform: "main",
        status: "scheduled",
        remaining: 0,
        totalDuration: 0,
        progress: 0,
        dwellRemaining: 0,
        waitMinutes: 0,
        blockId: null
      };
    }),
    blockLocks: {},
    logs: [],
    message: "指令システムを起動しました。列車を選択して進路を設定してください。",
    messageType: "normal",
    finished: false
  };
  activateDueTrains(state);
  const first = state.trains.find(function (train) { return train.status === "station"; });
  state.selectedTrainId = first ? first.id : state.trains[0].id;
  state.logs.unshift({ time: formatClock(state.clock), message: scenario.name + " " + scenario.sectionName + " のCTCを起動しました。", type: "normal" });
  return state;
}

export function getSelectedTrain(state) {
  return state.trains.find(function (train) { return train.id === state.selectedTrainId; }) || null;
}

export function getRouteCheck(state, scenario, train) {
  if (!train) return { ok: false, message: "列車を選択してください。" };
  if (train.status === "scheduled") return { ok: false, message: "発車時刻まで待機中です。" };
  if (train.status === "running") return { ok: false, message: "列車は閉そく区間を走行中です。" };
  if (train.status === "dwell") return { ok: false, message: "停車時間中です。発車までお待ちください。" };
  if (train.status === "arrived") return { ok: false, message: "この列車は終着駅に到着しています。" };
  if (train.status === "queue") return { ok: false, message: "駅構内の番線が空くまでお待ちください。" };

  const nextIndex = train.currentIndex + train.direction;
  if (nextIndex < 0 || nextIndex >= scenario.stations.length) {
    return { ok: false, message: "次の駅が設定されていません。" };
  }

  const blockId = getBlockId(scenario, train.currentIndex, nextIndex);
  const lockOwner = state.blockLocks[blockId];
  if (lockOwner && lockOwner !== train.id) {
    const owner = state.trains.find(function (item) { return item.id === lockOwner; });
    return { ok: false, message: "閉そく区間が" + (owner ? owner.number : lockOwner) + "により使用中です。" };
  }

  const nextStation = scenario.stations[nextIndex];
  const arrivalPlatform = nextStation.exchange ? (train.nextPlatform || "main") : "main";
  if (!nextStation.exchange && train.nextPlatform === "loop") {
    return { ok: false, message: nextStation.name + "には待避線が設定されていません。" };
  }
  if (isStationOccupied(state, nextIndex, arrivalPlatform, train.id)) {
    if (nextStation.exchange) {
      return { ok: false, message: nextStation.name + "の" + (arrivalPlatform === "loop" ? "待避線" : "本線") + "が使用中です。到着番線を変更してください。" };
    }
    return { ok: false, message: nextStation.name + "の駅構内が使用中です。" };
  }
  return {
    ok: true,
    message: "進路確認良好。次の閉そく区間は進路設定可能です。",
    nextIndex: nextIndex,
    blockId: blockId,
    arrivalPlatform: arrivalPlatform,
    nextStationName: nextStation.name
  };
}

export function setArrivalPlatform(state, scenario, trainId, platform) {
  const train = state.trains.find(function (item) { return item.id === trainId; });
  if (!train || train.status !== "station") {
    return { ok: false, message: "駅に停車している列車を選択してください。" };
  }
  const nextIndex = train.currentIndex + train.direction;
  const nextStation = scenario.stations[nextIndex];
  if (!nextStation || !nextStation.exchange) {
    return { ok: false, message: "次の駅には待避・交換線がありません。" };
  }
  if (platform !== "main" && platform !== "loop") {
    return { ok: false, message: "番線指定が正しくありません。" };
  }
  if (isStationOccupied(state, nextIndex, platform, train.id)) {
    return { ok: false, message: "指定した到着番線は使用中です。" };
  }
  train.nextPlatform = platform;
  logEvent(state, train.number + " の" + nextStation.name + "到着番線を" + (platform === "main" ? "本線" : "待避線") + "に設定。", "normal");
  return { ok: true, message: "次駅の到着番線を設定しました。" };
}

export function setRoute(state, scenario, trainId) {
  const train = state.trains.find(function (item) { return item.id === trainId; });
  const check = getRouteCheck(state, scenario, train);
  if (!check.ok) {
    state.message = check.message;
    state.messageType = "error";
    return check;
  }
  const sectionIndex = Math.min(train.currentIndex, check.nextIndex);
  const baseMinutes = scenario.sectionMinutes[sectionIndex] || 5;
  const type = TRAIN_TYPES[train.kind] || TRAIN_TYPES.local;
  const duration = Math.max(2, Math.ceil(baseMinutes / type.speed));
  state.blockLocks[check.blockId] = train.id;
  train.nextIndex = check.nextIndex;
  train.blockId = check.blockId;
  train.remaining = duration;
  train.totalDuration = duration;
  train.progress = 0;
  train.status = "running";
  logEvent(state, train.number + " " + scenario.stations[train.currentIndex].name + " → " +
    scenario.stations[check.nextIndex].name + " の進路を設定。信号進行。", "success");
  return { ok: true, message: check.nextStationName + "方面への進路を設定しました。" };
}

function arriveTrain(state, scenario, train) {
  if (train.blockId && state.blockLocks[train.blockId] === train.id) {
    delete state.blockLocks[train.blockId];
  }
  train.currentIndex = train.nextIndex;
  train.nextIndex = null;
  train.blockId = null;
  train.progress = 0;
  train.remaining = 0;
  train.totalDuration = 0;
  train.platform = train.nextPlatform || "main";
  train.nextPlatform = "main";

  const station = scenario.stations[train.currentIndex];
  if (train.currentIndex === train.destination) {
    train.status = "arrived";
    train.platform = "main";
    logEvent(state, train.number + " が終着駅 " + station.name + " に到着。", "success");
    return;
  }
  if (train.stops.indexOf(train.currentIndex) !== -1) {
    const type = TRAIN_TYPES[train.kind] || TRAIN_TYPES.local;
    train.dwellRemaining = type.dwell;
    train.status = train.dwellRemaining > 0 ? "dwell" : "station";
    logEvent(state, train.number + " が" + station.name + "に到着。停車扱い。", "normal");
  } else {
    train.dwellRemaining = 0;
    train.status = "station";
    logEvent(state, train.number + " が" + station.name + "を通過扱い。次の進路待ち。", "normal");
  }
}

export function advanceMinute(state, scenario) {
  if (state.finished) return;
  state.clock += 1;
  activateDueTrains(state);

  state.trains.forEach(function (train) {
    if (train.status === "running") {
      train.remaining -= 1;
      train.progress = train.totalDuration > 0 ? 1 - train.remaining / train.totalDuration : 1;
      if (train.remaining <= 0) arriveTrain(state, scenario, train);
    } else if (train.status === "dwell") {
      train.dwellRemaining -= 1;
      if (train.dwellRemaining <= 0) {
        train.dwellRemaining = 0;
        train.status = "station";
        logEvent(state, train.number + " が発車可能になりました。", "normal");
      }
    } else if (train.status === "station") {
      train.waitMinutes += 1;
    }
  });

  const allArrived = state.trains.every(function (train) { return train.status === "arrived"; });
  const allScheduledPassed = state.trains.every(function (train) { return train.departure <= state.clock; });
  if (allArrived && allScheduledPassed) {
    state.finished = true;
    state.running = false;
    logEvent(state, "この区間の模擬運行が終了しました。", "success");
  }
}

export function countOccupiedBlocks(state) {
  return Object.keys(state.blockLocks).length;
}

export function countRunningTrains(state) {
  return state.trains.filter(function (train) { return train.status === "running"; }).length;
}
