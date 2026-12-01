import {
  getNeighbors,
  getSwitchNodes,
  edgeKey,
  parseNode
} from "./track.js";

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
  const neighbors = getNeighbors(state, train.position);

  if (neighbors.length === 0) return null;

  const current = parseNode(train.position);
  const previous = train.previousPosition;

  if (previous && getSwitchNodes(state).includes(train.position)) {
    const branchNeighbors = neighbors.filter(node => {
      const edge = edgeKey(train.position, node);
      const point = parseNode(node);

      return (
        state.addedEdges.includes(edge) &&
        Math.abs(point.x - current.x) === 1 &&
        Math.abs(point.y - current.y) === 1
      );
    });

    if (branchNeighbors.length === 1) {
      const branchNode = branchNeighbors[0];
      const branchPoint = parseNode(branchNode);
      const branchDirection = Math.sign(branchPoint.x - current.x);

      const mainNeighbors = neighbors.filter(
        node => node !== branchNode
      );

      if (mainNeighbors.length === 2) {
        if (previous === branchNode) {
          const exit = mainNeighbors.find(node => {
            const point = parseNode(node);
            return Math.sign(point.x - current.x) === -branchDirection;
          });

          if (exit) return exit;
        }

        if (mainNeighbors.includes(previous)) {
          const previousPoint = parseNode(previous);
          const approachDirection = Math.sign(
            current.x - previousPoint.x
          );

          if (
            state.switches[train.position] === "branch" &&
            approachDirection === branchDirection
          ) {
            return branchNode;
          }

          return mainNeighbors.find(node => node !== previous) ?? null;
        }
      }
    }
  }

  const candidates = neighbors.filter(
    node => node !== previous
  );

  if (candidates.length === 0) return null;

  return candidates
    .map(node => ({
      node,
      distance: shortestDistance(state, node, train.target)
    }))
    .sort((a, b) => a.distance - b.distance)[0].node;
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