import { TRAIN_TYPES } from "./ctc-data.js";
import { getBlockId, getRouteCheck, formatClock } from "./ctc-core.js";

function esc(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function stationX(index, count) {
  const left = 74;
  const right = 1046;
  return left + (right - left) * index / Math.max(1, count - 1);
}

function trackY(scenario, direction) {
  if (scenario.lineType === "single") return 164;
  return direction > 0 ? 144 : 202;
}

function statusLabel(train) {
  if (train.status === "scheduled") return "発車前";
  if (train.status === "running") return "走行中";
  if (train.status === "dwell") return "停車中";
  if (train.status === "station") return "進路待ち";
  if (train.status === "queue") return "構内待ち";
  if (train.status === "arrived") return "到着";
  return train.status;
}

function trainPosition(scenario, train) {
  if (train.status === "running" && train.nextIndex !== null) {
    const fromX = stationX(train.currentIndex, scenario.stations.length);
    const toX = stationX(train.nextIndex, scenario.stations.length);
    const progress = Math.max(0, Math.min(1, train.progress));
    return { x: fromX + (toX - fromX) * progress, y: trackY(scenario, train.direction) };
  }
  if (train.currentIndex === null) return null;
  let y = trackY(scenario, train.direction);
  if (scenario.lineType === "single" && train.platform === "loop" && scenario.stations[train.currentIndex].exchange) y += 52;
  if (scenario.lineType === "double" && train.platform === "loop" && scenario.stations[train.currentIndex].exchange) y += train.direction > 0 ? 31 : -31;
  return { x: stationX(train.currentIndex, scenario.stations.length), y: y };
}

export function renderBoard(scenario, state, svg) {
  const stations = scenario.stations;
  const count = stations.length;
  const parts = [];
  const left = stationX(0, count);
  const right = stationX(count - 1, count);

  parts.push('<rect x="0" y="0" width="1120" height="340" fill="#f2eee5"/>');
  parts.push('<text x="26" y="26" class="diagram-direction">' + esc(scenario.directionPositive) + '　→</text>');
  parts.push('<text x="1093" y="26" class="diagram-direction" text-anchor="end">←　' + esc(scenario.directionNegative) + '</text>');

  if (scenario.lineType === "single") {
    const y = trackY(scenario, 1);
    parts.push('<path class="diagram-track" d="M ' + left + ' ' + y + ' H ' + right + '"/>');
    parts.push('<text x="30" y="' + (y - 16) + '" class="track-label">単線・上下共用</text>');
    stations.forEach(function (station, index) {
      if (!station.exchange) return;
      const x = stationX(index, count);
      const y2 = y + 52;
      parts.push('<path class="diagram-platform" d="M ' + (x - 34) + ' ' + (y - 12) + ' H ' + (x + 34) + '"/>');
      parts.push('<path class="diagram-siding" d="M ' + (x - 43) + ' ' + y + ' L ' + (x - 29) + ' ' + y2 + ' H ' + (x + 29) + ' L ' + (x + 43) + ' ' + y + '"/>');
      parts.push('<path class="diagram-platform" d="M ' + (x - 28) + ' ' + (y2 + 9) + ' H ' + (x + 28) + '"/>');
      parts.push('<text x="' + x + '" y="' + (y2 + 23) + '" class="track-label" text-anchor="middle">交換線</text>');
    });
  } else {
    const upY = trackY(scenario, -1);
    const downY = trackY(scenario, 1);
    parts.push('<path class="diagram-track" d="M ' + left + ' ' + upY + ' H ' + right + '"/>');
    parts.push('<path class="diagram-track" d="M ' + left + ' ' + downY + ' H ' + right + '"/>');
    parts.push('<text x="30" y="' + (upY - 15) + '" class="track-label">上り線</text>');
    parts.push('<text x="30" y="' + (downY + 20) + '" class="track-label">下り線</text>');
    stations.forEach(function (station, index) {
      if (!station.exchange) return;
      const x = stationX(index, count);
      parts.push('<path class="diagram-siding" d="M ' + (x - 39) + ' ' + (upY - 7) + ' L ' + (x - 29) + ' ' + (upY - 31) + ' H ' + (x + 29) + ' L ' + (x + 39) + ' ' + (upY - 7) + '"/>');
      parts.push('<path class="diagram-platform" d="M ' + (x - 26) + ' ' + (upY - 39) + ' H ' + (x + 26) + '"/>');
      parts.push('<path class="diagram-siding" d="M ' + (x - 39) + ' ' + (downY + 7) + ' L ' + (x - 29) + ' ' + (downY + 31) + ' H ' + (x + 29) + ' L ' + (x + 39) + ' ' + (downY + 7) + '"/>');
      parts.push('<path class="diagram-platform" d="M ' + (x - 26) + ' ' + (downY + 39) + ' H ' + (x + 26) + '"/>');
    });
  }

  stations.forEach(function (station, index) {
    const x = stationX(index, count);
    const y = scenario.lineType === "single" ? trackY(scenario, 1) : 173;
    parts.push('<line x1="' + x + '" y1="' + (y - 15) + '" x2="' + x + '" y2="' + (y + 15) + '" class="station-tick"/>');
    parts.push('<circle cx="' + x + '" cy="' + y + '" r="5.5" class="station-circle"/>');
    parts.push('<text x="' + x + '" y="77" class="station-name">' + esc(station.name) + '</text>');
    parts.push('<text x="' + x + '" y="92" class="station-km">' + station.km.toFixed(1) + ' km</text>');
    if (station.exchange) {
      const badgeY = scenario.lineType === "single" ? 101 : 263;
      parts.push('<rect x="' + (x - 23) + '" y="' + badgeY + '" width="46" height="15" rx="7" fill="#e7dfcd" stroke="#d0c4ad"/>');
      parts.push('<text x="' + x + '" y="' + (badgeY + 10.5) + '" text-anchor="middle" font-size="8" font-weight="700" fill="#786c58">交換駅</text>');
    }
  });

  for (let i = 0; i < count - 1; i++) {
    const x1 = stationX(i, count);
    const x2 = stationX(i + 1, count);
    const directions = scenario.lineType === "single" ? [1, -1] : [1, -1];
    directions.forEach(function (direction) {
      const blockId = getBlockId(scenario, i, i + 1);
      const lockId = scenario.lineType === "single" ? blockId : getBlockId(scenario, direction > 0 ? i : i + 1, direction > 0 ? i + 1 : i);
      const lockOwner = state.blockLocks[lockId];
      const ownerTrain = lockOwner ? state.trains.find(function (train) { return train.id === lockOwner; }) : null;
      const occupied = Boolean(ownerTrain && (scenario.lineType !== "single" || ownerTrain.direction === direction));
      const y = trackY(scenario, direction);
      const signalX = direction > 0 ? x1 + 21 : x2 - 21;
      const signalY = y + (direction > 0 ? -13 : 13);
      const lampClass = occupied ? "green" : "red";
      const label = scenario.lineType === "single" ? (direction > 0 ? "D" : "U") : (direction > 0 ? "D" : "U");
      parts.push('<line x1="' + signalX + '" y1="' + (signalY + 5) + '" x2="' + signalX + '" y2="' + (y + (direction > 0 ? -2 : 2)) + '" class="signal-post"/>');
      parts.push('<circle cx="' + signalX + '" cy="' + signalY + '" r="5" class="signal-lamp ' + lampClass + '"><title>' + (occupied ? "進路設定済み" : "停止") + '</title></circle>');
      if (i === 0 || i === count - 2) parts.push('<text x="' + signalX + '" y="' + (signalY + (direction > 0 ? -8 : 14)) + '" text-anchor="middle" class="signal-label">' + label + '</text>');
    });
  }

  parts.push('<text x="560" y="315" text-anchor="middle" class="diagram-note">閉そく区間ごとに進路を設定　・　進路設定中は区間をロック</text>');

  state.trains.forEach(function (train) {
    const position = trainPosition(scenario, train);
    if (!position) return;
    const type = TRAIN_TYPES[train.kind] || TRAIN_TYPES.local;
    const kind = train.kind || "local";
    const selected = train.id === state.selectedTrainId ? " selected" : "";
    const cssKind = kind + (train.status === "scheduled" ? " scheduled" : "");
    const x = Math.max(27, Math.min(1093, position.x));
    const y = position.y - 1;
    parts.push('<g class="train-token ' + cssKind + selected + '" data-train-id="' + esc(train.id) + '" tabindex="0" role="button" aria-label="' + esc(train.number + " " + type.label + " " + statusLabel(train)) + '" transform="translate(' + x + ' ' + y + ')">');
    parts.push('<rect x="-18" y="-10" width="36" height="20" rx="4"/>');
    parts.push('<text x="0" y="-2.5">' + esc(type.short) + '</text>');
    parts.push('<text x="0" y="6" class="token-number">' + esc(train.number) + '</text>');
    parts.push('</g>');
  });

  svg.innerHTML = parts.join("");
}

export function renderTrainList(scenario, state, container) {
  const html = state.trains.map(function (train) {
    const type = TRAIN_TYPES[train.kind] || TRAIN_TYPES.local;
    const selected = train.id === state.selectedTrainId ? " selected" : "";
    const waiting = train.status === "station" || train.status === "dwell" || train.status === "scheduled" ? " waiting" : "";
    const arrived = train.status === "arrived" ? " arrived" : "";
    let place = "発車予定 " + formatClock(train.departure);
    if (train.currentIndex !== null) place = scenario.stations[train.currentIndex].name;
    if (train.status === "running" && train.nextIndex !== null) {
      place = scenario.stations[train.currentIndex].name + " → " + scenario.stations[train.nextIndex].name;
    }
    return '<button type="button" class="train-row' + selected + '" data-train-id="' + esc(train.id) + '">' +
      '<span class="kind-chip ' + esc(train.kind) + '">' + esc(type.short) + '</span>' +
      '<span class="train-row-main"><span class="train-row-top"><strong class="train-row-number">' + esc(train.number) + '</strong><span class="train-row-name">' + esc(train.name) + '</span></span>' +
      '<span class="train-row-bottom"><span>' + esc(place) + '</span><span>' + formatClock(train.departure) + '発</span></span></span>' +
      '<span class="train-row-status' + waiting + arrived + '">' + esc(statusLabel(train)) + '</span></button>';
  }).join("");
  container.innerHTML = html || '<div class="no-trains">列車はありません。</div>';
}

export function renderSelectedTrain(scenario, state, container) {
  const train = state.trains.find(function (item) { return item.id === state.selectedTrainId; });
  if (!train) {
    container.innerHTML = '<div class="empty-selection"><span class="empty-icon">↗</span><strong>列車を選択してください</strong><small>配線図または列車一覧から選択できます。</small></div>';
    return;
  }
  const type = TRAIN_TYPES[train.kind] || TRAIN_TYPES.local;
  const position = train.currentIndex === null ? "発車時刻待ち" : scenario.stations[train.currentIndex].name;
  const nextIndex = train.currentIndex === null ? null : train.currentIndex + train.direction;
  const nextStation = nextIndex !== null && nextIndex >= 0 && nextIndex < scenario.stations.length ? scenario.stations[nextIndex] : null;
  const check = getRouteCheck(state, scenario, train);
  const selectedClass = train.kind;
  let platformHtml = '<div class="platform-select"><div class="platform-select-label">到着番線</div><div class="platform-unavailable">この列車は発車時刻待ちです。</div></div>';
  if (nextStation && train.status === "station" && !nextStation.exchange) {
    platformHtml = '<div class="platform-select"><div class="platform-select-label">到着番線</div><div class="platform-unavailable">' + esc(nextStation.name) + ' は通常の本線に進入します。</div></div>';
  }
  if (nextStation && nextStation.exchange && train.status === "station") {
    platformHtml = '<div class="platform-select"><div class="platform-select-label">' + esc(nextStation.name) + ' の到着番線</div><div class="platform-buttons">' +
      '<button type="button" class="platform-button' + (train.nextPlatform === "main" ? " active" : "") + '" data-platform="main">本線</button>' +
      '<button type="button" class="platform-button' + (train.nextPlatform === "loop" ? " active" : "") + '" data-platform="loop">待避線</button>' +
      '</div></div>';
  }
  const nextText = nextStation ? nextStation.name : train.status === "arrived" ? "到着済み" : "発車待ち";
  const waitText = train.waitMinutes > 0 ? train.waitMinutes + "分" : "なし";
  const routeMessage = check.ok ? check.message : check.message;
  const routeDisabled = check.ok ? "" : " disabled";
  const routeButtonText = train.status === "running" ? "進路設定済み・走行中" : train.status === "arrived" ? "終着駅に到着済み" : "次の駅への進路を設定";
  let actionHelp = "列車を選択してください。";
  if (train.status === "station") actionHelp = "到着番線を確認し、「次の駅への進路を設定」を押します。その後、上部の「運転開始」または「＋1分」で列車を進めます。";
  else if (train.status === "running") actionHelp = "列車は進路設定済みの閉そく区間を走行中です。到着するまで運転を進めてください。";
  else if (train.status === "dwell") actionHelp = "駅に停車中です。運転を進めると停車時間が経過し、次の進路を設定できるようになります。";
  else if (train.status === "scheduled") actionHelp = "発車時刻前です。「運転開始」または「＋1分」で発車時刻まで進めてください。";
  else if (train.status === "arrived") actionHelp = "この列車は終着駅に到着しています。";
  container.innerHTML =
    '<div class="selected-heading"><span class="selected-number">' + esc(train.number) + '</span><span class="kind-chip ' + selectedClass + '">' + esc(type.label) + '</span></div>' +
    '<div class="train-detail-grid">' +
      '<div class="train-detail"><span>列車名</span><strong>' + esc(train.name) + '</strong></div>' +
      '<div class="train-detail"><span>運転状態</span><strong>' + esc(statusLabel(train)) + '</strong></div>' +
      '<div class="train-detail"><span>現在位置</span><strong>' + esc(position) + '</strong></div>' +
      '<div class="train-detail"><span>待機時間</span><strong>' + esc(waitText) + '</strong></div>' +
    '</div>' +
    '<div class="route-next">次駅：<strong>' + esc(nextText) + '</strong></div>' +
    platformHtml +
    '<button type="button" class="route-button" id="routeButton"' + routeDisabled + '>' + routeButtonText + '</button>' +
    '<div class="route-help">' + esc(actionHelp) + '</div>' +
    '<div class="route-check-message' + (check.ok ? "" : " blocked") + '">' + esc(routeMessage) + '</div>';
}
