import { GRID } from "./state.js";
import {
  getSwitchNodes,
  isBaseEdge,
  getConstructionCost,
  getRequiredPlatformCount,
  edgeKey,
  parseNode
} from "./track.js";
function getPoint(node) {
  const [x, y] = node.split(",").map(Number);
  return { x: GRID.offsetX + x * GRID.spacing, y: GRID.offsetY + y * GRID.spacing };
}
function getDirectionLabel(from, to) {
  const start = parseNode(from);
  const end = parseNode(to);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? "東向き" : "西向き";
  }
  return dy > 0 ? "南向き" : "北向き";
}
function escapeAttribute(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
function getLineCoordinates(edge, offset = 0) {
  const [a, b] = edge.split("|");
  const first = getPoint(a);
  const second = getPoint(b);
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const length = Math.hypot(dx, dy) || 1;
  const offsetX = -dy / length * offset;
  const offsetY = dx / length * offset;
  return { x1: first.x + offsetX, y1: first.y + offsetY, x2: second.x + offsetX, y2: second.y + offsetY };
}
function renderStations(state, stage) {
  const platforms = [];
  const labels = [];
  for (const station of state.stations) {
    const stationPlatforms = state.platforms.filter(platform =>
      platform.stationId === station.id && state.edges.includes(platform.edge)
    );
    stationPlatforms.forEach((platform, index) => {
      const [a, b] = platform.edge.split("|");
      const line = getLineCoordinates(platform.edge, 13);
      const stationPoint = getPoint(station.node);
      const platformEnd = station.node === a ? { x: line.x1, y: line.y1 } : { x: line.x2, y: line.y2 };
      const normalX = (line.x1 - getPoint(a).x) / 13;
      const normalY = (line.y1 - getPoint(a).y) / 13;
      const labelX = (line.x1 + line.x2) / 2 + normalX * 20;
      const labelY = (line.y1 + line.y2) / 2 + normalY * 20;
      platforms.push(`
        <g class="platform-group">
          <line class="platform-connector" x1="${stationPoint.x}" y1="${stationPoint.y}" x2="${platformEnd.x}" y2="${platformEnd.y}" />
          <line class="platform-line" x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" />
          <line class="platform-edge" x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" />
          <text class="platform-label" x="${labelX}" y="${labelY}">${escapeAttribute(station.name)} ${index + 1}番</text>
        </g>
      `);
    });
    const required = getRequiredPlatformCount(stage, station);
    const hasEnough = stationPlatforms.length >= required;
    const point = getPoint(station.node);
    labels.push(`
      <g class="station-marker ${hasEnough ? "has-platform" : "no-platform"}">
        <circle cx="${point.x}" cy="${point.y - 25}" r="5" />
        <text class="station-label" x="${point.x}" y="${point.y - 34}">${escapeAttribute(station.name)}</text>
        <text class="station-platform-status" x="${point.x}" y="${point.y - 12}">ホーム ${stationPlatforms.length}/${required}</text>
      </g>
    `);
  }
  return `<g class="platforms">${platforms.join("")}</g><g class="stations">${labels.join("")}</g>`;
}
function renderTrackLines(state) {
  return state.edges.map(edge => {
    const [a, b] = edge.split("|");
    const first = getPoint(a);
    const second = getPoint(b);
    const added = !isBaseEdge(state, edge);
    const targetClass = state.phase === "build" && state.activeTool === "signal" ? "signal-target" : "";
    const platformTarget = state.phase === "build" && state.activeTool === "platform" && state.stations.some(station => station.node === a || station.node === b);
    return `
      <g class="track-group">
        <line class="track-hit-target" x1="${first.x}" y1="${first.y}" x2="${second.x}" y2="${second.y}" data-edge="${escapeAttribute(edge)}" />
        <line class="track-line ${added ? "added-track" : "base-track"} ${targetClass} ${platformTarget ? "platform-target" : ""}" x1="${first.x}" y1="${first.y}" x2="${second.x}" y2="${second.y}" />
      </g>
    `;
  }).join("");
}
function renderGrid() {
  const lines = [];
  for (let x = 0; x < GRID.columns; x++) {
    const point = getPoint(`${x},0`);
    lines.push(`<line class="board-grid" x1="${point.x}" y1="${GRID.offsetY}" x2="${point.x}" y2="${GRID.offsetY + (GRID.rows - 1) * GRID.spacing}" />`);
  }
  for (let y = 0; y < GRID.rows; y++) {
    const point = getPoint(`0,${y}`);
    lines.push(`<line class="board-grid" x1="${GRID.offsetX}" y1="${point.y}" x2="${GRID.offsetX + (GRID.columns - 1) * GRID.spacing}" y2="${point.y}" />`);
  }
  return `<g>${lines.join("")}</g>`;
}
function renderNodes(state) {
  const dots = [];
  const connectedNodes = new Set();
  const canSelectNodes = state.phase === "build" && state.activeTool === "track";
  for (const edge of state.edges) {
    const [a, b] = edge.split("|");
    connectedNodes.add(a);
    connectedNodes.add(b);
  }
  for (let x = 0; x < GRID.columns; x++) {
    for (let y = 0; y < GRID.rows; y++) {
      const node = `${x},${y}`;
      const point = getPoint(node);
      const connected = connectedNodes.has(node);
      const selected = state.selectedNode === node;
      const hitTarget = canSelectNodes ? `<circle class="grid-hit-target" cx="${point.x}" cy="${point.y}" r="31" data-node="${node}" />` : "";
      dots.push(`${hitTarget}<circle class="grid-dot ${connected ? "connected" : ""} ${selected ? "selected" : ""}" cx="${point.x}" cy="${point.y}" r="${selected ? 9 : 6}" />`);
    }
  }
  return `<g class="grid-node-layer">${dots.join("")}</g>`;
}
function renderSwitches(state) {
  return getSwitchNodes(state).map(node => {
    const point = getPoint(node);
    const setting = state.switches[node] ?? "main";
    const selected = state.selectedEquipment?.type === "switch" && state.selectedEquipment.id === node;
    return `<g class="switch-marker ${selected ? "selected" : ""}" data-switch-id="${node}"><circle cx="${point.x}" cy="${point.y}" r="12" /><text x="${point.x}" y="${point.y + 0.5}">${setting === "branch" ? "分" : "直"}</text></g>`;
  }).join("");
}
function renderSignals(state) {
  return state.signals.map(signal => {
    const [a] = signal.edge.split("|");
    const offset = signal.from === a ? -12 : 12;
    const line = getLineCoordinates(signal.edge, offset);
    const x = (line.x1 + line.x2) / 2;
    const y = (line.y1 + line.y2) / 2;
    const colorClass = signal.aspect === "green" ? "green" : "red";
    const selected = state.selectedEquipment?.type === "signal" && state.selectedEquipment.id === signal.id;
    return `<g class="signal-marker ${colorClass} ${selected ? "selected" : ""}" data-signal-id="${signal.id}"><circle cx="${x}" cy="${y}" r="8" /><text x="${x}" y="${y + 0.5}">S</text></g>`;
  }).join("");
}
function renderTrains(state, stage) {
  const trains = state.phase === "build"
    ? stage.trains.map(train => ({ id: train.id, edge: edgeKey(train.startEdge[0], train.startEdge[1]), status: "preview" }))
    : state.trains;
  return trains.map(train => {
    const [a, b] = train.edge.split("|");
    const occupiedPlatform = train.occupiedPlatformEdge && state.platforms.some(platform => platform.edge === train.occupiedPlatformEdge);
    const line = getLineCoordinates(train.edge, occupiedPlatform ? 13 : 0);
    const x = (line.x1 + line.x2) / 2;
    const y = (line.y1 + line.y2) / 2;
    const trainClass = `train-${train.id.toLowerCase()}`;
    const statusClass = train.status === "stopped" ? "stopped" : train.status === "crashed" ? "crashed" : train.status === "arrived" ? "arrived" : "";
    const selectedClass = state.selectedTrainId === train.id ? "selected" : "";
    return `
      <g class="train-marker ${trainClass} ${statusClass} ${selectedClass}" data-train-id="${escapeAttribute(train.id)}" data-edge="${escapeAttribute(train.edge)}">
        <rect x="${x - 13}" y="${y - 9}" width="26" height="18" rx="4" />
        <text x="${x}" y="${y + 0.5}">${escapeAttribute(train.id)}</text>
      </g>
    `;
  }).join("");
}
export function renderTrackBoard(state, stage) {
  return `${renderGrid()}<g>${renderTrackLines(state)}</g>${renderStations(state, stage)}${renderNodes(state)}<g>${renderSwitches(state)}</g><g>${renderSignals(state)}</g><g>${renderTrains(state, stage)}</g>`;
}
export function renderBuildStats(state, stage) {
  const cost = getConstructionCost(state, stage);
  const diagonalCount = state.addedEdges.filter(edge => {
    const [a, b] = edge.split("|");
    const first = a.split(",").map(Number);
    const second = b.split(",").map(Number);
    return Math.abs(first[0] - second[0]) === 1 && Math.abs(first[1] - second[1]) === 1;
  }).length;
  const straightCount = state.addedEdges.length - diagonalCount;
  const turnoutCount = getSwitchNodes(state).length;
  return `
    <div class="stat-box total"><span>総建設コスト</span><strong>${cost.total} / ${stage.budget}</strong></div>
    <div class="stat-box"><span>直線線路</span><strong>${straightCount} × ${stage.costs.straight}</strong><small>= ${straightCount * stage.costs.straight} コスト</small></div>
    <div class="stat-box"><span>斜線線路</span><strong>${diagonalCount} × ${stage.costs.diagonal}</strong><small>= ${diagonalCount * stage.costs.diagonal} コスト</small></div>
    <div class="stat-box"><span>分岐器</span><strong>${turnoutCount} × ${stage.costs.turnout}</strong><small>= ${cost.turnouts} コスト</small></div>
    <div class="stat-box"><span>信号機</span><strong>${state.signals.length} × ${stage.costs.signal}</strong><small>= ${cost.signals} コスト</small></div>
    <div class="stat-box"><span>ホーム</span><strong>${state.platforms.length} × ${stage.costs.platform}</strong><small>= ${cost.platforms} コスト</small></div>
  `;
}
export function renderSwitchControls(state) {
  const nodes = getSwitchNodes(state);
  if (nodes.length === 0) return `<div class="train-detail">分岐器がありません。</div>`;
  return nodes.map((node, index) => {
    const setting = state.switches[node] ?? "main";
    const selected = state.selectedEquipment?.type === "switch" && state.selectedEquipment.id === node;
    return `<button class="operation-control ${selected ? "selected" : ""}" data-operation-switch="${node}"><span>分岐器${index + 1}</span><strong class="control-state">${setting === "branch" ? "分岐側" : "直進側"}</strong></button>`;
  }).join("");
}
export function renderSignalControls(state) {
  if (state.signals.length === 0) return `<div class="train-detail">信号機は設置されていません。</div>`;
  return state.signals.map((signal, index) => {
    const isGreen = signal.aspect === "green";
    const selected = state.selectedEquipment?.type === "signal" && state.selectedEquipment.id === signal.id;
    return `<button class="operation-control ${selected ? "selected" : ""}" data-operation-signal="${signal.id}"><span>信号機${index + 1}（${getDirectionLabel(signal.from, signal.to)}）</span><strong class="control-state ${isGreen ? "green" : "red"}">${isGreen ? "進行" : "停止"}</strong></button>`;
  }).join("");
}
export function renderTrainStatus(state) {
  return state.trains.map(train => {
    let status = train.motionState;
    if (train.status === "arrived") status = "到着・ホーム占有中";
    if (train.status === "stopped") status = `停車中（${Math.ceil(train.stopRemaining / 2)}秒）`;
    if (train.status === "crashed") status = "運行不能";
    return `<div class="train-row"><div><div class="train-name">${escapeAttribute(train.label)}</div><div class="train-detail">${escapeAttribute(train.edge.replace("|", " → "))}</div></div><strong class="${train.status === "stopped" ? "train-stopped-label" : ""}">${escapeAttribute(status)}</strong></div>`;
  }).join("");
}
function findRoute(state, start, goal) {
  const queue = [start];
  const previous = new Map([[start, null]]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === goal) break;
    for (const next of state.edges.flatMap(edge => {
      const [a, b] = edge.split("|");
      if (a === current) return [b];
      if (b === current) return [a];
      return [];
    })) {
      if (previous.has(next)) continue;
      previous.set(next, current);
      queue.push(next);
    }
  }
  if (!previous.has(goal)) return null;
  const path = [];
  let current = goal;
  while (current !== null) {
    path.unshift(current);
    current = previous.get(current);
  }
  return path;
}
export function renderTrainRouteInfo(state, stage) {
  const id = state.selectedTrainId;
  if (!id) return "";
  const config = stage.trains.find(train => train.id === id);
  if (!config) return "";
  const activeTrain = state.trains.find(train => train.id === id);
  const originStation = stage.stations.find(station => config.startEdge.includes(station.node));
  const destinationStation = stage.stations.find(station => station.node === config.target);
  const viaStations = (config.viaStations ?? []).map(stationId => stage.stations.find(station => station.id === stationId)).filter(Boolean);
  const visitedStops = activeTrain?.visitedStops ?? [];
  let currentNode = activeTrain ? activeTrain.toNode : config.startEdge[1];
  let routeConnected = true;
  const routeDescriptions = [];
  for (const station of viaStations) {
    if (visitedStops.includes(station.id)) {
      routeDescriptions.push(`<div class="route-step visited"><span class="route-step-marker">✓</span><div><strong>${escapeAttribute(station.name)}</strong><small>経由済み</small></div></div>`);
      continue;
    }
    const route = routeConnected ? findRoute(state, currentNode, station.node) : null;
    if (!route) {
      routeConnected = false;
      routeDescriptions.push(`<div class="route-step incomplete"><span class="route-step-marker">!</span><div><strong>${escapeAttribute(station.name)}</strong><small>線路の接続が必要</small></div></div>`);
    } else {
      routeDescriptions.push(`<div class="route-step"><span class="route-step-marker">●</span><div><strong>${escapeAttribute(station.name)}</strong><small>必須経由駅・途中停車</small></div></div>`);
      currentNode = station.node;
    }
  }
  const destinationRoute = routeConnected ? findRoute(state, currentNode, config.target) : null;
  if (destinationStation && destinationRoute) {
    routeDescriptions.push(`<div class="route-step"><span class="route-step-marker">●</span><div><strong>${escapeAttribute(destinationStation.name)}</strong><small>最終目的地</small></div></div>`);
  } else {
    routeConnected = false;
    routeDescriptions.push(`<div class="route-step incomplete"><span class="route-step-marker">!</span><div><strong>${escapeAttribute(destinationStation?.name ?? "目的地")}</strong><small>線路の接続が必要</small></div></div>`);
  }
  const originText = originStation ? originStation.name : `待機線（${config.startEdge[0]} → ${config.startEdge[1]}）`;
  const currentPosition = activeTrain ? `現在位置：${activeTrain.edge.replace("|", " → ")}` : `初期位置：${config.startEdge[0]} → ${config.startEdge[1]}`;
  return `
    <div class="train-route-heading"><strong>${escapeAttribute(config.label)}の運行条件</strong><span>${escapeAttribute(id)}</span><button type="button" class="route-close-button" data-close-train-route aria-label="運行条件を閉じる">×</button></div>
    <div class="train-route-current">${escapeAttribute(currentPosition)}</div>
    <div class="route-step"><span class="route-step-marker">1</span><div><strong>出発：${escapeAttribute(originText)}</strong><small>${escapeAttribute(config.startEdge.join(" → "))}</small></div></div>
    <div class="route-step-list">${routeDescriptions.join("")}</div>
    <div class="train-route-status ${routeConnected ? "connected" : "incomplete"}">${routeConnected ? "必要な駅まで線路が接続されています。" : "表示された区間の線路を接続してください。"}</div>
    <div class="train-route-guide"><strong>運行のヒント</strong><p>実際の進路は線路の配置と分岐器の設定で変わります。到着済みの列車はホームを占有し続けるため、別の列車は空いているホームへ進みます。</p></div>
  `;
}