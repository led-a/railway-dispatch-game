import { getNeighbors, getSwitchNodes, edgeKey } from "./track.js";

export function createTrains() {
  return [
    {
      id: "A",
      label: "列車A",
      position: "0,3",
      previousPosition: null,
      target: "10,3",
      status: "running",
      motionState: "発車待ち",
      steps: 0
    },
    {
      id: "B",
      label: "列車B",
      position: "10,3",
      previousPosition: null,
      target: "0,3",
      status: "running",
      motionState: "発車待ち",
      steps: 0
    }
  ];
}
function shortestDistance(state, start, goal) {
  const queue = [{ node: start, distance: 0 }];
  const visited = new Set([start]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current.node === goal) return current.distance;
    for (const next of getNeighbors(state, current.node)) {
      if (visited.has(next)) continue;
      visited.add(next);
      queue.push({
        node: next,
        distance: current.distance + 1
      });
    }
  }
  return Infinity;
}
function getNextNode(state, train) {
  const candidates = getNeighbors(state, train.position)
    .filter(node => node !== train.previousPosition);
  if (candidates.length === 0) return null;
  const ranked = candidates
    .map(node => ({
      node,
      distance: shortestDistance(state, node, train.target)
    }))
    .sort((a, b) => a.distance - b.distance);
  const isSwitch = getSwitchNodes(state).includes(train.position);
  if (
    isSwitch &&
    state.switches[train.position] === "branch" &&
    ranked.length >= 2
  ) {
    return ranked[1].node;
  }
  return ranked[0].node;
}
export function tickTrains(state) {
  const plans = new Map();
  const blocked = new Set();
  let waitingCount = 0;
  for (const train of state.trains) {
    if (train.status !== "running") continue;
    const nextNode = getNextNode(state, train);
    if (!nextNode) {
      train.motionState = "進路なし";
      waitingCount++;
      continue;
    }
    const signal = state.signals.find(item =>
      item.edge === edgeKey(train.position, nextNode)
    );
    if (signal && signal.aspect === "red") {
      train.motionState = "停止信号";
      waitingCount++;
      continue;
    }
    plans.set(train.id, nextNode);
    train.motionState = "走行中";
  }
  for (const train of state.trains) {
    if (!plans.has(train.id)) continue;
    const nextNode = plans.get(train.id);
    for (const other of state.trains) {
      if (other.id === train.id || other.status !== "running") continue;
      const otherNext = plans.get(other.id);
      if (
        other.position === nextNode ||
        otherNext === nextNode ||
        (otherNext === train.position && other.position === nextNode)
      ) {
        blocked.add(train.id);
        blocked.add(other.id);
      }
    }
  }
  for (const train of state.trains) {
    if (!plans.has(train.id) || blocked.has(train.id)) continue;
    const nextNode = plans.get(train.id);
    train.previousPosition = train.position;
    train.position = nextNode;
    train.steps++;
    train.motionState = "走行中";
    if (train.position === train.target) {
      train.status = "arrived";
      train.motionState = "到着";
    }
  }
  for (const train of state.trains) {
    if (blocked.has(train.id)) {
      train.motionState = "進路待ち";
      waitingCount++;
    }
  }
  state.elapsedTicks++;
  state.waitCount += waitingCount;
  return {
    allArrived: state.trains.length > 0 &&
      state.trains.every(train => train.status === "arrived"),
    waitingCount
  };
}