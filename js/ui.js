import { GRID } from "./state.js";
import {
  getNeighbors,
  getSwitchNodes,
  isBaseEdge
} from "./track.js";

function getPoint(node) {
  const [x, y] = node.split(",").map(Number);
  return {
    x: GRID.offsetX + x * GRID.spacing,
    y: GRID.offsetY + y * GRID.spacing
  };
}
function escapeAttribute(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
export function renderTrackBoard(state) {
  const gridLines = [];
  for (let x = 0; x < GRID.columns; x++) {
    const point = getPoint(`${x},0`);
    gridLines.push(
      `<line class="board-grid" x1="${point.x}" y1="${GRID.offsetY}" x2="${point.x}" y2="${GRID.offsetY + (GRID.rows - 1) * GRID.spacing}" />`
    );
  }
  for (let y = 0; y < GRID.rows; y++) {
    const point = getPoint(`0,${y}`);
    gridLines.push(
      `<line class="board-grid" x1="${GRID.offsetX}" y1="${point.y}" x2="${GRID.offsetX + (GRID.columns - 1) * GRID.spacing}" y2="${point.y}" />`
    );
  }
  const trackLines = state.edges.map(edge => {
    const [a, b] = edge.split("|");
    const first = getPoint(a);
    const second = getPoint(b);
    const added = !isBaseEdge(state, edge);
    const extraClass = added ? "added-track" : "base-track";
    const targetClass =
      state.phase === "build" && state.activeTool === "signal"
        ? "signal-target"
        : "";
    return `
      <line
        class="track-line ${extraClass} ${targetClass}"
        x1="${first.x}"
        y1="${first.y}"
        x2="${second.x}"
        y2="${second.y}"
        data-edge="${escapeAttribute(edge)}"
      />
    `;
  }).join("");
  const stationMiddle = state.stageId === 2
    ? (() => {
        const point = getPoint("4,3");
        return `
          <g>
            <rect class="station-box" x="${point.x - 24}" y="${point.y - 36}" width="48" height="20" rx="5" />
            <text class="station-label" x="${point.x}" y="${point.y - 22}">中駅</text>
          </g>
        `;
      })()
    : "";
  const connectedNodes = new Set();
  for (const edge of state.edges) {
    const [a, b] = edge.split("|");
    connectedNodes.add(a);
    connectedNodes.add(b);
  }
  const gridDots = [];
  for (let x = 0; x < GRID.columns; x++) {
    for (let y = 0; y < GRID.rows; y++) {
      const node = `${x},${y}`;
      const point = getPoint(node);
      const connected = connectedNodes.has(node);
      const selected = state.selectedNode === node;
      gridDots.push(`
        <circle
          class="grid-hit-target"
          cx="${point.x}"
          cy="${point.y}"
          r="24"
          data-node="${node}"
        />
        <circle
          class="grid-dot ${connected ? "connected" : ""} ${selected ? "selected" : ""}"
          cx="${point.x}"
          cy="${point.y}"
          r="${selected ? 8 : 5}"
        />
      `);
    }
  }
  const stationWest = getPoint("0,3");
  const stationEast = getPoint("10,3");
  const stations = `
    <g>
      <rect class="station-box" x="${stationWest.x - 24}" y="${stationWest.y - 36}" width="48" height="20" rx="5" />
      <text class="station-label" x="${stationWest.x}" y="${stationWest.y - 22}">西駅</text>
      <rect class="station-box" x="${stationEast.x - 24}" y="${stationEast.y - 36}" width="48" height="20" rx="5" />
      <text class="station-label" x="${stationEast.x}" y="${stationEast.y - 22}">東駅</text>
      ${stationMiddle}
    </g>
  `;
  const switchMarkers = getSwitchNodes(state).map(node => {
    const point = getPoint(node);
    const setting = state.switches[node] ?? "main";
    return `
      <g class="switch-marker" data-switch-id="${node}">
        <circle cx="${point.x}" cy="${point.y}" r="12" />
        <text x="${point.x}" y="${point.y + 0.5}">${setting === "branch" ? "分" : "直"}</text>
      </g>
    `;
  }).join("");
  const signalMarkers = state.signals.map(signal => {
    const [a, b] = signal.edge.split("|");
    const first = getPoint(a);
    const second = getPoint(b);
    const x = (first.x + second.x) / 2;
    const y = (first.y + second.y) / 2 - 13;
    const colorClass = signal.aspect === "green" ? "green" : "red";
    return `
      <g class="signal-marker ${colorClass}" data-signal-id="${signal.id}">
        <circle cx="${x}" cy="${y}" r="10" />
        <text x="${x}" y="${y + 0.5}">S</text>
      </g>
    `;
  }).join("");
  const trainMarkers = state.trains.map(train => {
    const point = getPoint(train.position);
    const trainClass =
      train.id === "A" ? "train-a" :
      train.id === "B" ? "train-b" :
      "train-c";
    return `
      <g class="train-marker ${trainClass}">
        <circle cx="${point.x}" cy="${point.y}" r="14" />
        <text x="${point.x}" y="${point.y + 0.5}">${train.id}</text>
      </g>
    `;
  }).join("");
  return `
    <g>${gridLines.join("")}</g>
    <g>${trackLines}</g>
    <g>${stations}</g>
    <g>${gridDots.join("")}</g>
    <g>${switchMarkers}</g>
    <g>${signalMarkers}</g>
    <g>${trainMarkers}</g>
  `;
}
export function renderBuildStats(state, stage) {
  const usedTrack = state.addedEdges.length;
  const usedSwitches = getSwitchNodes(state).length;
  const usedSignals = state.signals.length;
  return `
    <div class="stat-box">
      <span>追加線路</span>
      <strong>${usedTrack}/${stage.limits.trackSegments}</strong>
    </div>
    <div class="stat-box">
      <span>分岐器</span>
      <strong>${usedSwitches}/${stage.limits.turnouts}</strong>
    </div>
    <div class="stat-box">
      <span>信号機</span>
      <strong>${usedSignals}/${stage.limits.signals}</strong>
    </div>
  `;
}
export function renderSwitchControls(state) {
  const nodes = getSwitchNodes(state);
  if (nodes.length === 0) {
    return `<div class="train-detail">分岐器がありません。</div>`;
  }
  return nodes.map((node, index) => {
    const setting = state.switches[node] ?? "main";
    return `
      <button class="operation-control" data-operation-switch="${node}">
        <span>分岐器${index + 1}（${node}）</span>
        <strong class="control-state">${setting === "branch" ? "分岐側" : "直進側"}</strong>
      </button>
    `;
  }).join("");
}
export function renderSignalControls(state) {
  if (state.signals.length === 0) {
    return `<div class="train-detail">信号機は設置されていません。</div>`;
  }
  return state.signals.map((signal, index) => {
    const stateText = signal.aspect === "green" ? "進行" : "停止";
    const colorClass = signal.aspect === "green" ? "green" : "red";
    return `
      <button class="operation-control" data-operation-signal="${signal.id}">
        <span>信号機${index + 1}</span>
        <strong class="control-state ${colorClass}">${stateText}</strong>
      </button>
    `;
  }).join("");
}
export function renderTrainStatus(state) {
  return state.trains.map(train => {
    const status = train.status === "arrived"
      ? "到着"
      : train.motionState;
    return `
      <div class="train-row">
        <div>
          <div class="train-name">${train.label}</div>
          <div class="train-detail">${train.position} → ${train.target}</div>
        </div>
        <strong>${status}</strong>
      </div>
    `;
  }).join("");
}