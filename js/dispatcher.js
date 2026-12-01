import { getNeighbors, edgeKey } from "./track.js";
import { SWITCH_NODES } from "./state.js";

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

    if (current.node === goal) {
      return current.distance;
    }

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

function findNormalNextNode(state, train) {
  const neighbors = getNeighbors(state, train.position)
    .filter(node => node !== train.previousPosition);

  if (neighbors.length === 0) return null;

  let bestNode = null;
  let bestDistance = Infinity;

  for (const neighbor of neighbors) {
    const distance = shortestDistance(
      state,
      neighbor,
      train.target
    );

    if (distance < bestDistance) {
      bestDistance = distance;
      bestNode = neighbor;
    }
  }

  return bestNode;
}

function getNextNode(state, train) {
  const current = train.position;
  const previous = train.previousPosition;

  if (current === SWITCH_NODES.left) {
    const setting = state.switches[SWITCH_NODES.left];

    if (previous === "1,3") {
      return setting === "branch" ? "2,2" : "3,3";
    }

    if (previous === "3,3" || previous === "2,2") {
      return "1,3";
    }
  }

  if (current === SWITCH_NODES.right) {
    const setting = state.switches[SWITCH_NODES.right];

    if (previous === "9,3") {
      return setting === "branch" ? "8,2" : "7,3";
    }

    if (previous === "7,3" || previous === "8,2") {
      return "9,3";
    }
  }

  return findNormalNextNode(state, train);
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

      if (other.position === nextNode) {
        blocked.add(train.id);
        blocked.add(other.id);
      }

      if (
        plans.get(other.id) === train.position &&
        other.position === nextNode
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