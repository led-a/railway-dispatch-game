import { createInitialState } from "./state.js";
import { getStage, getNextStage } from "./stages.js";
import {
  addTrackPath,
  addSignal,
  addPlatform,
  removePlatform,
  removeTrackEdge,
  removeSignal,
  applySampleLayout,
  validateLayout,
  getSwitchNodes,
  getConstructionCost,
  getRequiredPlatformCount
} from "./track.js";
import { createTrains, tickTrains } from "./dispatcher.js";
import {
  renderTrackBoard,
  renderBuildStats,
  renderSwitchControls,
  renderSignalControls,
  renderTrainStatus,
  renderTrainRouteInfo
} from "./ui.js";
let stage = getStage(1);
let state = createInitialState(stage);
let timer = null;
let simulationSpeed = 1;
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
  resultRestartButton: document.querySelector("#resultRestartButton"),
  stageRules: document.querySelector("#stageRules"),
  stageFooterLabel: document.querySelector("#stageFooterLabel"),
  nextStageButton: document.querySelector("#nextStageButton"),
  speedControls: document.querySelector("#speedControls"),
  trainRouteInfo: document.querySelector("#trainRouteInfo")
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
  const construction = getConstructionCost(state, stage);
  const efficiency = Math.max(0, 100 - Math.max(0, construction.total - 20) * 3);
  const total = Math.round(safety * 0.4 + punctuality * 0.35 + efficiency * 0.25);
  return {
    safety,
    punctuality,
    efficiency,
    total,
    ticks: state.elapsedTicks,
    waits: state.waitCount,
    constructionCost: construction.total,
    trackCost: construction.track,
    turnoutCost: construction.turnouts,
    signalCost: construction.signals,
    platformCost: construction.platforms
  };
}
function renderResult() {
  const result = state.result;
  if (!result) return;
  const gameOver = result.gameOver;
  elements.resultSummary.innerHTML = `
    <div class="result-title ${gameOver ? "game-over" : ""}">${gameOver ? "ゲームオーバー！" : "全列車が目的地に到着！"}</div>
    <div class="result-description">${gameOver ? result.reason : `${state.trains.length}本の列車がすべて目的地に到着しました。`}</div>
    <div class="result-title ${gameOver ? "game-over" : ""}">総合評価：${result.total}点</div>
  `;
  elements.resultMetrics.innerHTML = `
    <div class="result-metric"><span>安全性</span><strong>${result.safety}点</strong></div>
    <div class="result-metric"><span>定時性</span><strong>${result.punctuality}点</strong></div>
    <div class="result-metric"><span>設備効率</span><strong>${result.efficiency}点</strong></div>
    <div class="result-metric"><span>運行ステップ</span><strong>${result.ticks}</strong></div>
    <div class="result-metric"><span>待機回数</span><strong>${result.waits}</strong></div>
    <div class="result-metric"><span>総建設コスト</span><strong>${result.constructionCost}</strong></div>
    <div class="result-metric"><span>線路</span><strong>${result.trackCost}</strong></div>
    <div class="result-metric"><span>分岐器</span><strong>${result.turnoutCost}</strong></div>
    <div class="result-metric"><span>信号機</span><strong>${result.signalCost}</strong></div>
    <div class="result-metric"><span>ホーム</span><strong>${result.platformCost}</strong></div>
  `;
}
function render() {
  const phaseNames = { build: "建設フェーズ", operation: "運行フェーズ", result: "結果発表" };
  elements.phaseName.textContent = phaseNames[state.phase];
  elements.stageNumber.textContent = `STAGE ${stage.number}`;
  elements.stageTitle.textContent = stage.name;
  elements.stageDescription.textContent = stage.description;
  const platformRules = stage.stations.map(station => {
    const required = getRequiredPlatformCount(stage, station);
    return `<li>${station.name}：ホーム${required}か所以上</li>`;
  }).join("");
  const signalRule = stage.signalRequirement
    ? `<li>中央の単線区間の好きな位置に東向き・西向きの信号機を各1基設置</li>`
    : stage.requiredSignals?.length
      ? `<li>指定区間に両方向の信号機を計${stage.requiredSignals.length * 2}基設置（同じ線路を2回タップ）</li>`
      : "";
  elements.stageRules.innerHTML = `
    <li>建設コスト上限：${stage.budget}</li>
    <li>直線線路：${stage.costs.straight}コスト</li>
    <li>斜線線路：${stage.costs.diagonal}コスト</li>
    <li>分岐器：1か所につき${stage.costs.turnout}コスト</li>
    <li>信号機：1基につき${stage.costs.signal}コスト</li>
    <li>ホーム：1か所につき${stage.costs.platform}コスト</li>
    ${platformRules}
    ${signalRule}
    <li class="stage-hint">ヒント：${stage.hint ?? "列車の運行経路を確認して、必要な設備を配置しましょう。"}</li>
  `;
  elements.stageFooterLabel.textContent = `STAGE ${stage.number} : ${stage.name}`;
  elements.nextStageButton.hidden = !getNextStage(stage.id) || Boolean(state.result?.gameOver);
  elements.trackBoard.innerHTML = renderTrackBoard(state, stage);
  elements.buildPanel.hidden = state.phase !== "build";
  elements.operationPanel.hidden = state.phase !== "operation";
  elements.resultPanel.hidden = state.phase !== "result";
  elements.selectedNodeLabel.textContent = state.selectedNode ?? "未選択";
  elements.buildStats.innerHTML = renderBuildStats(state, stage);
  elements.switchControls.innerHTML = renderSwitchControls(state);
  elements.signalControls.innerHTML = renderSignalControls(state);
  elements.trainStatus.innerHTML = renderTrainStatus(state);
  elements.operationStats.textContent = `経過ステップ：${state.elapsedTicks}　待機回数：${state.waitCount}`;
  elements.runButton.textContent = state.running ? "Ⅱ 一時停止" : "▶ 運行開始";
  elements.stepButton.disabled = state.running;
  elements.sampleLayoutButton.disabled = !(stage.sampleEdges?.length);
  elements.message.textContent = state.message;
  elements.trainRouteInfo.innerHTML = renderTrainRouteInfo(state, stage);
  elements.trainRouteInfo.hidden = !state.selectedTrainId;
  elements.speedControls.querySelectorAll("[data-simulation-speed]").forEach(button => {
    const active = Number(button.dataset.simulationSpeed) === simulationSpeed;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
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
  state.result = { ...calculateResult(), gameOver, reason };
  state.phase = "result";
  state.message = gameOver ? reason : "運行が完了しました。";
  render();
}
function stepSimulation() {
  if (state.phase !== "operation") return;
  const result = tickTrains(state, stage);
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
  timer = setInterval(stepSimulation, 500 / simulationSpeed);
  setMessage("列車の運行中です。分岐器と信号機を操作できます。");
  render();
}
function changeSimulationSpeed(speed) {
  if (![0.5, 1, 2, 4].includes(speed)) return;
  simulationSpeed = speed;
  if (state.running && timer !== null) {
    clearInterval(timer);
    timer = setInterval(stepSimulation, 500 / simulationSpeed);
  }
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
  state.trains = createTrains(stage);
  setMessage("建設完了！列車は独立して同時に運行します。分岐器と信号機を確認してください。", "success");
  render();
}
function toggleSignal(signalId) {
  const signal = state.signals.find(item => item.id === signalId);
  if (!signal) return;
  const index = state.signals.findIndex(item => item.id === signalId) + 1;
  state.selectedEquipment = { type: "signal", id: signalId };
  signal.aspect = signal.aspect === "green" ? "red" : "green";
  setMessage(`信号機${index}を${signal.aspect === "green" ? "進行" : "停止"}に切り替えました。`);
  render();
}
function toggleSwitch(node) {
  if (!(node in state.switches)) return;
  const index = getSwitchNodes(state).indexOf(node) + 1;
  state.selectedEquipment = { type: "switch", id: node };
  state.switches[node] = state.switches[node] === "branch" ? "main" : "branch";
  setMessage(`分岐器${index}を${state.switches[node] === "branch" ? "分岐側" : "直進側"}に切り替えました。`);
  render();
}
function handleNodeClick(node) {
  if (state.phase !== "build" || state.activeTool !== "track") return;
  if (!state.selectedNode) {
    state.selectedNode = node;
    setMessage(`${node} を選択しました。接続したい地点を選択してください。`);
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
  if (state.activeTool === "platform") {
    const result = addPlatform(state, edge, stage);
    setMessage(result.message, result.ok ? "success" : "error");
    render();
    return;
  }
  if (state.activeTool === "signal") {
    const result = addSignal(state, edge, stage);
    setMessage(result.message, result.ok ? "success" : "error");
    render();
    return;
  }
  if (state.activeTool === "erase") {
    const platformResult = removePlatform(state, edge);
    if (platformResult.ok) {
      setMessage(platformResult.message, "success");
      render();
      return;
    }
    const result = removeTrackEdge(state, edge);
    setMessage(result.message, result.ok ? "success" : "error");
    render();
  }
}
function handleBoardClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const trainMarker = target.closest("[data-train-id]");
  const signalMarker = target.closest("[data-signal-id]");
  const switchMarker = target.closest("[data-switch-id]");
  const edgeMarker = target.closest("[data-edge]");
  const nodeMarker = target.closest("[data-node]");
  if (trainMarker && state.phase === "build" && state.activeTool === "platform") {
    handleEdgeClick(trainMarker.dataset.edge);
    return;
  }
  if (trainMarker) {
    const id = trainMarker.dataset.trainId;
    state.selectedTrainId = state.selectedTrainId === id ? null : id;
    if (state.selectedTrainId) {
      const train = stage.trains.find(item => item.id === id);
      setMessage(`${train.label}の運行経路を表示しています。`);
    } else {
      setMessage("車両の経路表示を閉じました。");
    }
    render();
    return;
  }
  if (state.phase === "operation") {
    if (signalMarker) {
      toggleSignal(signalMarker.dataset.signalId);
      return;
    }
    if (switchMarker) toggleSwitch(switchMarker.dataset.switchId);
    return;
  }
  if (state.phase !== "build") return;
  if (state.activeTool === "erase" && signalMarker) {
    const result = removeSignal(state, signalMarker.dataset.signalId);
    setMessage(result.message, result.ok ? "success" : "error");
    render();
    return;
  }
  if (edgeMarker) {
    handleEdgeClick(edgeMarker.dataset.edge);
    return;
  }
  if (nodeMarker) handleNodeClick(nodeMarker.dataset.node);
}
function addSampleLayout() {
  if (state.phase !== "build") return;
  const result = applySampleLayout(state, stage);
  if (!result.ok) {
    setMessage(result.message, "error");
    return;
  }
  state.selectedNode = null;
  setMessage(result.message, "success");
  render();
}
function resetGame() {
  stopTimer();
  state = createInitialState(stage);
  render();
}
function replaySameLayout() {
  if (state.phase !== "result") return;
  stopTimer();
  const savedEdges = [...state.edges];
  const savedAddedEdges = [...state.addedEdges];
  const savedSignals = state.signals.map(signal => ({ ...signal, aspect: "red" }));
  const savedPlatforms = state.platforms.map(platform => ({ ...platform }));
  state = createInitialState(stage);
  state.edges = savedEdges;
  state.addedEdges = savedAddedEdges;
  state.signals = savedSignals;
  state.platforms = savedPlatforms;
  state.switches = {
    ...Object.fromEntries(getSwitchNodes(state).map(node => [node, "main"])),
    ...(stage.initialSwitches ?? {})
  };
  state.phase = "operation";
  state.activeTool = null;
  state.trains = createTrains(stage);
  state.message = "同じ配線とホームでもう一度挑戦できます。";
  render();
}
function goToNextStage() {
  if (state.phase !== "result" || state.result?.gameOver) return;
  const nextStage = getNextStage(stage.id);
  if (!nextStage) return;
  stopTimer();
  stage = nextStage;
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
      track: "2地点を選択して線路を敷設します。分岐器は斜め1区間で作ります。",
      platform: "駅に接する線路をタップしてください。線路の近くなら少しずれても選択できます。同じ駅に複数設置できます。",
      signal: "線路をタップすると片方向の信号機を設置します。同じ線路をもう一度タップすると反対方向も設置できます。",
      erase: "ホーム・追加線路・信号機をタップして撤去してください。"
    };
    setMessage(messages[nextTool]);
  }
  render();
}
document.querySelectorAll("[data-tool]").forEach(button => button.addEventListener("click", () => setActiveTool(button.dataset.tool)));
elements.trackBoard.addEventListener("click", handleBoardClick);
elements.finishBuildButton.addEventListener("click", finishConstruction);
elements.sampleLayoutButton.addEventListener("click", addSampleLayout);
elements.runButton.addEventListener("click", toggleRun);
elements.stepButton.addEventListener("click", stepSimulation);
elements.resetButton.addEventListener("click", resetGame);
elements.resultRestartButton.addEventListener("click", replaySameLayout);
elements.nextStageButton.addEventListener("click", goToNextStage);
elements.switchControls.addEventListener("click", event => {
  const button = event.target.closest("[data-operation-switch]");
  if (button) toggleSwitch(button.dataset.operationSwitch);
});
elements.signalControls.addEventListener("click", event => {
  const button = event.target.closest("[data-operation-signal]");
  if (button) toggleSignal(button.dataset.operationSignal);
});
elements.trainRouteInfo.addEventListener("click", event => {
  if (!event.target.closest("[data-close-train-route]")) return;
  state.selectedTrainId = null;
  render();
});
elements.speedControls.addEventListener("click", event => {
  const button = event.target.closest("[data-simulation-speed]");
  if (!button) return;
  changeSimulationSpeed(Number(button.dataset.simulationSpeed));
});
window.addEventListener("beforeunload", stopTimer);
render();