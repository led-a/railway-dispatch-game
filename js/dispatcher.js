import {
  getNeighbors,
  getSwitchNodes,
  edgeKey,
  parseNode
} from "./track.js";

export function createTrains(stage) {
  return stage.trains.map(config => {
    const fromNode = config.startEdge[0];
    const toNode = config.startEdge[1];

    return {
      id: config.id,
      label: config.label,
      fromNode,
      toNode,
      edge: edgeKey(fromNode, toNode),
      target: config.target,
      requiredStops: (config.viaStations ?? [])
        .map(stationId => {
          const station = stage.stations.find(
            item => item.id === stationId
          );
          return station
            ? {
                id: station.id,
                node: station.node,
                name: station.name
              }
            : null;
        })
        .filter(Boolean),
      status: "running",
      motionState: config.delayTicks ? "発車待ち" : "走行中",
      steps: 0,
      delayRemaining: config.delayTicks ?? 0,
      stopRemaining: 0,
      stoppedAt: null,
      visitedStops: [...(config.visitedStops ?? [])]
    };
  });
}

function getNextRequiredStop(train) {
  return (train.requiredStops ?? []).find(
    station => !train.visitedStops.includes(station.id)
  ) ?? null;
}

function getRouteTarget(train) {
  return getNextRequiredStop(train)?.node ?? train.target;
}

function shortestDistance(state, start, goal, blockedNode = null) {
  if (start === goal) return 0;
  const queue = [{ node: start, distance: 0 }];
  const visited = new Set([start]);

  while (queue.length > 0) {
    const current = queue.shift();

    for (const next of getNeighbors(state, current.node)) {
      if (next === blockedNode || visited.has(next)) continue;
      if (next === goal) return current.distance + 1;
      visited.add(next);
      queue.push({
        node: next,
        distance: current.distance + 1
      });
    }
  }
  return Infinity;
}

function getBranchNeighbor(state, node) {
  const current = parseNode(node);
  return getNeighbors(state, node).filter(next => {
    const point = parseNode(next);
    return Math.abs(point.x - current.x) === 1 &&
      Math.abs(point.y - current.y) === 1;
  });
}

function getTurnoutAxis(node, mainNeighbors) {
  const current = parseNode(node);

  if (mainNeighbors.length !== 2) return null;

  const points = mainNeighbors.map(parseNode);

  if (points.every(point => point.y === current.y)) {
    return "x";
  }

  if (points.every(point => point.x === current.x)) {
    return "y";
  }

  return null;
}

function chooseBestNeighbor(state, candidates, target, blockedNode = null) {
  return candidates
    .map(node => ({
      node,
      distance: shortestDistance(state, node, target, blockedNode)
    }))
    .filter(item => Number.isFinite(item.distance))
    .sort((a, b) => a.distance - b.distance)[0]?.node ?? null;
}

function getNextNode(state, train) {
  const currentNode = train.toNode;
  const previousNode = train.fromNode;
  const target = getRouteTarget(train);
  const requiredStop = getNextRequiredStop(train);

  if (
    currentNode === train.target &&
    !requiredStop
  ) {
    return { arrived: true };
  }

  if (currentNode === target) {
    return {
      gameOver: true,
      reason: `${train.label}が経由駅に停車できませんでした。`
    };
  }

  const neighbors = getNeighbors(state, currentNode);

  if (neighbors.length === 0) {
    return {
      gameOver: true,
      reason: `${train.label}の前方で線路が途切れ、運行不能になりました。`
    };
  }

  if (getSwitchNodes(state).includes(currentNode)) {
    const branchNeighbors = getBranchNeighbor(state, currentNode);

    if (branchNeighbors.length === 1) {
      const branchNode = branchNeighbors[0];
      const mainNeighbors = neighbors.filter(
        node => node !== branchNode
      );

      const axis = getTurnoutAxis(currentNode, mainNeighbors);

      if (axis && mainNeighbors.length === 2) {
        const setting = state.switches[currentNode] ?? "main";

        if (previousNode === branchNode) {
          const next = chooseBestNeighbor(
            state,
            mainNeighbors,
            target,
            currentNode
          );

          if (!next) {
            return {
              gameOver: true,
              reason: `${train.label}の分岐器の先に目的地へ続く線路がありません。`
            };
          }

          return { node: next };
        }

        if (mainNeighbors.includes(previousNode)) {
          const previousPoint = parseNode(previousNode);
          const currentPoint = parseNode(currentNode);
          const branchPoint = parseNode(branchNode);

          const approachDirection = Math.sign(
            currentPoint[axis] - previousPoint[axis]
          );

          const branchDirection = Math.sign(
            branchPoint[axis] - currentPoint[axis]
          );

          const branchHasRoute =
            branchNode === target ||
            getNeighbors(state, branchNode).some(next =>
              next !== currentNode &&
              Number.isFinite(
                shortestDistance(
                  state,
                  next,
                  target,
                  currentNode
                )
              )
            );

          if (
            setting === "branch" &&
            branchHasRoute &&
            approachDirection === branchDirection
          ) {
            return { node: branchNode };
          }

          if (
            setting === "branch" &&
            branchHasRoute &&
            approachDirection !== branchDirection
          ) {
            return {
              gameOver: true,
              reason: `${train.label}が分岐器の不正な方向から進入し、脱線しました。`
            };
          }

          const candidates = mainNeighbors.filter(
            node => node !== previousNode
          );

          const next = chooseBestNeighbor(
            state,
            candidates,
            target,
            currentNode
          );

          if (!next) {
            return {
              gameOver: true,
              reason: `${train.label}の前方で線路が途切れました。`
            };
          }

          return { node: next };
        }
      }
    }
  }

  const candidates = neighbors.filter(
    node => node !== previousNode
  );

  const next = chooseBestNeighbor(
    state,
    candidates,
    target,
    currentNode
  );

  if (!next) {
    return {
      gameOver: true,
      reason: `${train.label}の前方で目的地へ続く線路がありません。`
    };
  }

  return { node: next };
}

function finishWithDerailment(state, train, reason) {
  train.status = "crashed";
  train.motionState = "脱線";

  state.collisionCount++;
  state.elapsedTicks++;

  return {
    gameOver: true,
    allArrived: false,
    reason,
    waitingCount: 0
  };
}

function finishWithCollision(state, trains, reason, moves = []) {
  for (const move of moves) {
    move.train.fromNode = move.train.toNode;
    move.train.toNode = move.nextNode;
    move.train.edge = move.edge;
    move.train.steps++;
  }

  for (const train of trains) {
    train.status = "crashed";
    train.motionState = "衝突";
  }

  state.collisionCount++;
  state.elapsedTicks++;

  return {
    gameOver: true,
    allArrived: false,
    reason,
    waitingCount: 0
  };
}

function getPlatformStation(state, stage, edge, train) {
  const platform = state.platforms.find(item => item.edge === edge);
  if (!platform) return null;
  const station = stage.stations.find(
    item => item.id === platform.stationId
  );
  if (
    !station ||
    station.type !== "intermediate" ||
    train.visitedStops.includes(station.id)
  ) {
    return null;
  }
  return station;
}
function moveTrain(train, nextNode, nextEdge, state, stage) {
  const requiredStop = getNextRequiredStop(train);
  const reachedRequiredStop =
    requiredStop && nextNode === requiredStop.node;

  train.fromNode = train.toNode;
  train.toNode = nextNode;
  train.edge = nextEdge;
  train.steps++;

  if (train.toNode === train.target && !requiredStop) {
    train.status = "arrived";
    train.motionState = "到着";
    return;
  }

  const requiredStation = reachedRequiredStop
    ? stage.stations.find(
        station => station.id === requiredStop.id
      )
    : null;

  const platformStation = getPlatformStation(
    state,
    stage,
    nextEdge,
    train
  );

  const station = requiredStation ?? platformStation;

  if (station) {
    train.status = "stopped";
    train.motionState = "停車中";
    train.stopRemaining = station.stopTicks ?? stage.stopTicks ?? 6;
    train.stoppedAt = station.id;

    if (!train.visitedStops.includes(station.id)) {
      train.visitedStops.push(station.id);
    }

    return;
  }

  train.motionState = "走行中";
}

export function tickTrains(state, stage) {
  const plans = new Map();
  let waitingCount = 0;

  for (const train of state.trains) {
    if (train.status === "arrived" || train.status === "crashed") {
      continue;
    }

    if (train.status === "stopped") {
      train.stopRemaining--;

      if (train.stopRemaining <= 0) {
        train.status = "running";
        train.motionState = "発車";
        train.stoppedAt = null;
      } else {
        train.motionState = "停車中";
      }

      continue;
    }

    if (train.delayRemaining > 0) {
      train.delayRemaining--;
      train.motionState = "発車待ち";
      continue;
    }

    const route = getNextNode(state, train);

    if (route.gameOver) {
      return finishWithDerailment(
        state,
        train,
        route.reason
      );
    }

    if (route.arrived) {
      train.status = "arrived";
      train.motionState = "到着";
      continue;
    }

    const nextNode = route.node;
    const nextEdge = edgeKey(train.toNode, nextNode);

    if (!state.edges.includes(nextEdge)) {
      return finishWithDerailment(
        state,
        train,
        `${train.label}が線路のない場所へ進もうとして脱線しました。`
      );
    }

    const signal = state.signals.find(
      item => item.edge === nextEdge
    );

    if (signal && signal.aspect === "red") {
      train.motionState = "停止信号";
      waitingCount++;
      continue;
    }

    plans.set(train.id, {
      train,
      nextNode,
      edge: nextEdge
    });

    train.motionState = "走行中";
  }

  const moving = [...plans.values()];

  for (let i = 0; i < moving.length; i++) {
    for (let j = i + 1; j < moving.length; j++) {
      const a = moving[i];
      const b = moving[j];

      if (a.edge === b.edge) {
        return finishWithCollision(
          state,
          [a.train, b.train],
          `${a.train.label}と${b.train.label}が同じ線路区間に進入し、衝突しました。`,
          [a, b]
        );
      }

      if (a.nextNode === b.nextNode) {
        return finishWithCollision(
          state,
          [a.train, b.train],
          `${a.train.label}と${b.train.label}が同じ地点に同時に進入し、衝突しました。`,
          [a, b]
        );
      }
    }
  }

  for (const move of moving) {
    for (const other of state.trains) {
      if (other.id === move.train.id) continue;
      if (other.status === "arrived" || other.status === "crashed") continue;

      if (move.edge === other.edge) {
        return finishWithCollision(
          state,
          [move.train, other],
          `${move.train.label}が${other.label}のいる線路区間に進入し、衝突しました。`,
          [move]
        );
      }
    }
  }

  for (const move of moving) {
    moveTrain(
      move.train,
      move.nextNode,
      move.edge,
      state,
      stage
    );
  }

  state.elapsedTicks++;
  state.waitCount += waitingCount;

  return {
    gameOver: false,
    allArrived:
      state.trains.length > 0 &&
      state.trains.every(train => train.status === "arrived"),
    waitingCount
  };
}