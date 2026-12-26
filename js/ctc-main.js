import { SCENARIOS, getScenario } from "./ctc-data.js";
import {
  createInitialState,
  getSelectedTrain,
  getRouteCheck,
  setRoute,
  setArrivalPlatform,
  advanceMinute,
  formatClock,
  countRunningTrains,
  countOccupiedBlocks
} from "./ctc-core.js";
import { renderBoard, renderTrainList, renderSelectedTrain } from "./ctc-view.js";

const elements = {
  clock: document.querySelector("#clockDisplay"),
  runningCount: document.querySelector("#runningCount"),
  occupiedCount: document.querySelector("#occupiedCount"),
  title: document.querySelector("#routeTitle"),
  description: document.querySelector("#routeDescription"),
  scenario: document.querySelector("#scenarioSelect"),
  lineType: document.querySelector("#lineTypeBadge"),
  stationCount: document.querySelector("#stationCountLabel"),
  board: document.querySelector("#ctcBoard"),
  message: document.querySelector("#dispatchMessage"),
  log: document.querySelector("#operationLog"),
  trainList: document.querySelector("#trainList"),
  selectedPanel: document.querySelector("#selectedTrainPanel"),
  trainCount: document.querySelector("#trainCount"),
  play: document.querySelector("#playButton"),
  step: document.querySelector("#stepButton"),
  reset: document.querySelector("#resetButton")
};

let scenario = getScenario("bantan");
let state = createInitialState(scenario);
let timer = null;

function pushLog(message, type) {
  state.logs.unshift({ time: formatClock(state.clock), message: message, type: type || "normal" });
  state.logs = state.logs.slice(0, 7);
}

function stopTimer() {
  if (timer !== null) {
    window.clearInterval(timer);
    timer = null;
  }
  state.running = false;
  elements.play.textContent = "▶ 運転開始";
}

function renderLogs() {
  elements.log.innerHTML = state.logs.map(function (item) {
    return '<li><time>' + item.time + '</time><span>' + item.message + '</span></li>';
  }).join("");
}

function render() {
  elements.clock.textContent = formatClock(state.clock);
  elements.runningCount.innerHTML = countRunningTrains(state) + ' <small>/ ' + state.trains.length + '本</small>';
  elements.occupiedCount.textContent = String(countOccupiedBlocks(state));
  elements.title.innerHTML = scenario.name + ' <span>' + scenario.sectionName + '</span>';
  elements.description.textContent = scenario.description;
  elements.lineType.textContent = scenario.lineTypeLabel;
  elements.stationCount.textContent = scenario.stations.length + "駅・" + (scenario.stations.length - 1) + "閉そく区間";
  elements.trainCount.textContent = state.trains.length + "本";
  elements.message.textContent = state.message;
  elements.message.className = "message-banner" + (state.messageType === "error" ? " error" : state.messageType === "success" ? " success" : "");
  elements.play.textContent = state.running ? "Ⅱ 一時停止" : "▶ 運転開始";
  renderBoard(scenario, state, elements.board);
  renderTrainList(scenario, state, elements.trainList);
  renderSelectedTrain(scenario, state, elements.selectedPanel);
  renderLogs();
  document.querySelectorAll("[data-speed]").forEach(function (button) {
    button.classList.toggle("active", Number(button.dataset.speed) === state.speed);
  });
}

function startTimer() {
  if (state.finished) return;
  if (timer !== null) return;
  state.running = true;
  elements.play.textContent = "Ⅱ 一時停止";
  timer = window.setInterval(function () {
    advanceMinute(state, scenario);
    if (state.finished) stopTimer();
    render();
  }, Math.max(160, 850 / state.speed));
  render();
}

function resetScenario() {
  stopTimer();
  state = createInitialState(scenario);
  render();
}

function selectTrain(id) {
  const train = state.trains.find(function (item) { return item.id === id; });
  if (!train) return;
  state.selectedTrainId = id;
  const check = getRouteCheck(state, scenario, train);
  state.message = train.number + " を選択。 " + check.message;
  state.messageType = check.ok ? "normal" : "normal";
  render();
}

elements.scenario.addEventListener("change", function (event) {
  scenario = getScenario(event.target.value);
  resetScenario();
});

elements.play.addEventListener("click", function () {
  if (state.running) {
    stopTimer();
    pushLog("シミュレーションを一時停止。", "normal");
    render();
  } else {
    startTimer();
  }
});

elements.step.addEventListener("click", function () {
  if (timer !== null) stopTimer();
  advanceMinute(state, scenario);
  render();
});

elements.reset.addEventListener("click", resetScenario);

document.addEventListener("click", function (event) {
  const trainButton = event.target.closest("[data-train-id]");
  if (trainButton) {
    selectTrain(trainButton.dataset.trainId);
    return;
  }

  const speedButton = event.target.closest("[data-speed]");
  if (speedButton) {
    state.speed = Number(speedButton.dataset.speed) || 1;
    if (timer !== null) {
      stopTimer();
      startTimer();
    }
    render();
    return;
  }

  const platformButton = event.target.closest("[data-platform]");
  if (platformButton) {
    const train = getSelectedTrain(state);
    const result = setArrivalPlatform(state, scenario, train ? train.id : "", platformButton.dataset.platform);
    state.message = result.message;
    state.messageType = result.ok ? "success" : "error";
    render();
    return;
  }

  if (event.target.closest("#routeButton")) {
    const train = getSelectedTrain(state);
    if (!train) return;
    const result = setRoute(state, scenario, train.id);
    state.message = result.message || state.message;
    state.messageType = result.ok ? "success" : "error";
    render();
  }
});

document.addEventListener("keydown", function (event) {
  const trainToken = event.target.closest && event.target.closest(".train-token");
  if (trainToken && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    selectTrain(trainToken.dataset.trainId);
  }
});

render();
