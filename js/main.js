import { createInitialState } from "./state.js";
import { getStage } from "./stages.js";
import {
  addTrackPath,
  addSignal,
  removeTrackEdge,
  removeSignal,
  applySampleLayout,
  validateLayout,
  getSwitchNodes
} from "./track.js";
import { createTrains, tickTrains } from "./dispatcher.js";
import {
  renderTrackBoard,
  renderBuildStats,
  renderSwitchControls,
  renderSignalControls,
  renderTrainStatus
} from "./ui.js";

const stage = getStage(1);
let state = createInitialState(stage);
let timer = null;

const elements = {
  phaseName: document.querySelector("#phaseName"),
  stageNumber: document.querySelector("#stageNumber"),
  stageTitle: document.querySelector("#stageTitle"),
  stageDescription: document.querySelector("#stageDescription"),
  trackBoard: document.querySelector("#trackBoard"),
  message: document.querySelector("#message"),
  selectedNodeLabel: document.querySelector("#selectedNodeLabel"),
  buildPanel: document.querySelector("#buildPanel"),
  operationPanel: document.querySelector("#operationPanel"),
  resultPanel: document.querySelector("#resultPanel"),
  buildStats: document.querySelector("#buildStats"),
  switchControls: document.querySelector("#switchControls"),
  signalControls: document.querySelector("#signalControls"),
  trainStatus: document.querySelector("#trainStatus"),
  operationStats: document.querySelector("#operationStats"),
  resultSummary: document.querySelector("#resultSummary"),
  resultMetrics: document.querySelector("#resultMetrics"),
  runButton: document.querySelector("#runButton"),
  finishBuildButton: document.querySelector("#finishBuildButton"),
  sampleLayoutButton: document.querySelector("#sampleLayoutButton"),
  stepButton: document.querySelector("#stepButton"),
  resetButton: document.querySelector("#resetButton"),
  resultRestartButton: document.querySelector("#resultRestartButton")
};

function setMessage(message, type = "") {
  state.message = message;
  elements.message.textContent = message;
  elements.message.className = `message ${type}`;
}
function updateToolButtons() {
  document.querySelectorAll("[data-tool]").forEach(button => {
    const active = button.dataset.tool === state.activeTool;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}
function calculateResult() {
  const safety = state.collisionCount === 0 ? 100 : 0;
  const punctuality = Math.max(0, 100 - state.waitCount * 2);
  const infrastructurePenalty = Math.max(
    0,
    state.addedEdges.length - 8
  ) * 4;
  const efficiency = Math.max(0, 100 - infrastructurePenalty);
  const total = Math.round(
    safety * 0.4 +
    punctuality * 0.35 +
    efficiency * 0.25
  );
  return {
    safety,
    punctuality,
    efficiency,
    total,
    ticks: state.elapsedTicks,
    waits: state.waitCount,
    track: state.addedEdges.length,
    signals: state.signals.length
  };
}
function renderResult() {
  const result = state.result;
  if (!result) return;

  const gameOver = result.gameOver;

  elements.resultSummary.innerHTML = `
    <div class="result-title ${gameOver ? "game-over" : ""}">
      ${gameOver ? "ゲームオーバー！" : "全列車が目的地に到着！"}
    </div>
    <div class="result-description">
      ${gameOver
        ? result.reason
        : "2本の列車が運行を完了しました。運行の安全性、定時性、設備の効率を評価します。"}
    </div>
    <div class="result-title ${gameOver ? "game-over" : ""}">
      総合評価：${result.total}点
    </div>
  `;

  elements.resultMetrics.innerHTML = `
    <div class="result-metric"><span>安全性</span><strong>${result.safety}点</strong></div>
    <div class="result-metric"><span>定時性</span><strong>${result.punctuality}点</strong></div>
    <div class="result-metric"><span>設備効率</span><strong>${result.efficiency}点</strong></div>
    <div class="result-metric"><span>運行ステップ</span><strong>${result.ticks}</strong></div>
    <div class="result-metric"><span>待機回数</span><strong>${result.waits}</strong></div>
    <div class="result-metric"><span>追加線路</span><strong>${result.track}区間</strong></div>
    <div class="result-metric"><span>信号機</span><strong>${result.signals}基</strong></div>
  `;
}
function render() {
  const phaseNames = {
    build: "建設フェーズ",
    operation: "運行フェーズ",
    result: "結果発表"
  };
  elements.phaseName.textContent = phaseNames[state.phase];
  elements.stageNumber.textContent = `STAGE ${stage.number}`;
  elements.stageTitle.textContent = stage.name;
  elements.stageDescription.textContent = stage.description;
  elements.trackBoard.innerHTML = renderTrackBoard(state);
  elements.buildPanel.hidden = state.phase !== "build";
  elements.operationPanel.hidden = state.phase !== "operation";
  elements.resultPanel.hidden = state.phase !== "result";
  elements.selectedNodeLabel.textContent = state.selectedNode ?? "未選択";
  elements.buildStats.innerHTML = renderBuildStats(state, stage);
  elements.switchControls.innerHTML = renderSwitchControls(state);
  elements.signalControls.innerHTML = renderSignalControls(state);
  elements.trainStatus.innerHTML = renderTrainStatus(state);
  elements.operationStats.textContent =
    `経過ステップ：${state.elapsedTicks}　待機回数：${state.waitCount}`;
  elements.runButton.textContent = state.running
    ? "Ⅱ 一時停止"
    : "▶ 運行開始";
  elements.stepButton.disabled = state.running;
  elements.message.textContent = state.message;
  updateToolButtons();
  if (state.phase === "result") renderResult();
}
function stopTimer() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
  state.running = false;
}
function finishOperation(gameOver = false, reason = "") {
  stopTimer();
  state.result = {
    ...calculateResult(),
    gameOver,
    reason
  };
  state.phase = "result";
  state.message = gameOver ? reason : "運行が完了しました。";
  render();
}
function stepSimulation() {
  if (state.phase !== "operation") return;
  const result = tickTrains(state);
  if (result.gameOver) {
    finishOperation(true, result.reason);
    return;
  }
  if (result.allArrived) {
    finishOperation();
    return;
  }
  render();
}
function toggleRun() {
  if (state.phase !== "operation") return;
  if (state.running) {
    stopTimer();
    setMessage("運行を一時停止しました。");
    render();
    return;
  }
  state.running = true;
  timer = setInterval(stepSimulation, 700);
  setMessage("列車の運行中です。信号機と分岐器を操作してください。");
  render();
}
function finishConstruction() {
  const validation = validateLayout(state, stage);
  if (!validation.ok) {
    setMessage(validation.errors.join(" "), "error");
    return;
  }
  state.phase = "operation";
  state.selectedNode = null;
  state.activeTool = null;
  state.trains = createTrains();
  setMessage(
    "建設完了！分岐器と信号機を確認して、運行を開始してください。",
    "success"
  );
  render();
}
function toggleSignal(signalId) {
  const signal = state.signals.find(item => item.id === signalId);
  if (!signal) return;
  signal.aspect = signal.aspect === "green" ? "red" : "green";
  setMessage(
    `信号機を${signal.aspect === "green" ? "進行" : "停止"}に切り替えました。`
  );
  render();
}
function toggleSwitch(node) {
  if (!(node in state.switches)) return;
  state.switches[node] =
    state.switches[node] === "branch" ? "main" : "branch";
  setMessage(
    `分岐器 ${node} を${state.switches[node] === "branch" ? "分岐側" : "直進側"}に切り替えました。`
  );
  render();
}
function handleNodeClick(node) {
  if (state.phase !== "build" || state.activeTool !== "track") return;
  if (!state.selectedNode) {
    state.selectedNode = node;
    setMessage(
      `${node} を選択しました。同じ横列または縦列にある2点目を選択してください。`
    );
    render();
    return;
  }
  if (state.selectedNode === node) {
    state.selectedNode = null;
    setMessage("地点の選択を解除しました。");
    render();
    return;
  }
  const result = addTrackPath(state, state.selectedNode, node, stage);
  if (!result.ok) {
    state.selectedNode = node;
    setMessage(result.message, "error");
    render();
    return;
  }
  state.selectedNode = null;
  setMessage(result.message, "success");
  render();
}
function handleEdgeClick(edge) {
  if (state.phase !== "build") return;
  if (state.activeTool === "signal") {
    const result = addSignal(state, edge, stage);
    setMessage(result.message, result.ok ? "success" : "error");
    render();
    return;
  }
  if (state.activeTool === "erase") {
    const result = removeTrackEdge(state, edge);
    setMessage(result.message, result.ok ? "success" : "error");
    render();
  }
}
function handleBoardClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const signalMarker = target.closest("[data-signal-id]");
  const switchMarker = target.closest("[data-switch-id]");
  const edgeMarker = target.closest("[data-edge]");
  const nodeMarker = target.closest("[data-node]");
  if (state.phase === "operation") {
    if (signalMarker) {
      toggleSignal(signalMarker.dataset.signalId);
      return;
    }
    if (switchMarker) {
      toggleSwitch(switchMarker.dataset.switchId);
      return;
    }
    return;
  }
  if (state.phase !== "build") return;
  if (state.activeTool === "erase" && signalMarker) {
    const result = removeSignal(state, signalMarker.dataset.signalId);
    setMessage(result.message, result.ok ? "success" : "error");
    render();
    return;
  }
  if (switchMarker && state.activeTool === "track") {
    handleNodeClick(switchMarker.dataset.switchId);
    return;
  }
  if (edgeMarker) {
    handleEdgeClick(edgeMarker.dataset.edge);
    return;
  }
  if (nodeMarker) {
    handleNodeClick(nodeMarker.dataset.node);
  }
}
function addSampleLayout() {
  if (state.phase !== "build") return;
  const result = applySampleLayout(state, stage);
  if (!result.ok) {
    setMessage(result.message, "error");
    return;
  }
  addSignal(state, "3,3|4,3", stage);
  addSignal(state, "6,3|7,3", stage);
  state.selectedNode = null;
  setMessage(result.message, "success");
  render();
}
function resetGame() {
  stopTimer();
  state = createInitialState(stage);
  render();
}
function setActiveTool(tool) {
  if (state.phase !== "build") return;
  const nextTool = state.activeTool === tool ? null : tool;
  state.activeTool = nextTool;
  state.selectedNode = null;
  if (!nextTool) {
    setMessage("操作ツールの選択を解除しました。");
  } else {
    const messages = {
      track: "通常線路は縦・横に敷設できます。分岐器を作る場合は、本線の地点と斜め隣の地点を選択してください。",
      signal: "信号機を設置したい線路をタップしてください。",
      erase: "撤去したい追加線路や信号機をタップしてください。"
    };
    setMessage(messages[nextTool]);
  }
  render();
}

document.querySelectorAll("[data-tool]").forEach(button => {
  button.addEventListener("click", () => {
    setActiveTool(button.dataset.tool);
  });
});
elements.trackBoard.addEventListener("click", handleBoardClick);
elements.finishBuildButton.addEventListener("click", finishConstruction);
elements.sampleLayoutButton.addEventListener("click", addSampleLayout);
elements.runButton.addEventListener("click", toggleRun);
elements.stepButton.addEventListener("click", stepSimulation);
elements.resetButton.addEventListener("click", resetGame);
elements.resultRestartButton.addEventListener("click", resetGame);
elements.switchControls.addEventListener("click", event => {
  const button = event.target.closest("[data-operation-switch]");
  if (button) toggleSwitch(button.dataset.operationSwitch);
});
elements.signalControls.addEventListener("click", event => {
  const button = event.target.closest("[data-operation-signal]");
  if (button) toggleSignal(button.dataset.operationSignal);
});
window.addEventListener("beforeunload", stopTimer);
render();