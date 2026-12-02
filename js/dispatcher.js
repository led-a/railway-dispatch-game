import { getNeighbors, getSwitchNodes, edgeKey, parseNode } from "./track.js";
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
      targetPlatformEdge: config.targetPlatformEdge ?? null,
      requiredStops: (config.viaStations ?? []).map(stationId => {
        const station = stage.stations.find(item => item.id === stationId);
        return station ? { id: station.id, node: station.node, name: station.name } : null;
      }).filter(Boolean),
      status: "running",
      motionState: config.delayTicks ? "発車待ち" : "走行中",
      steps: 0,
      delayRemaining: config.delayTicks ?? 0,
      stopRemaining: 0,
      stoppedAt: null,
      visitedStops: [...(config.visitedStops ?? [])],
      occupiedPlatformEdge: null
    };
  });
}
function getNextRequiredStop(train) {
  return (train.requiredStops ?? []).find(station => !train.visitedStops.includes(station.id)) ?? null;
}
function getRouteTarget(train) {
  return getNextRequiredStop(train)?.node ?? train.target;
}
function getBlockedEdges(state, train) {
  const blocked = new Set();
  for (const other of state.trains) {
    if (other.id === train.id || other.status === "crashed") continue;
    const stationary =
      other.status === "arrived" ||
      other.status === "stopped" ||
      other.delayRemaining > 0;
    if (stationary) {
      blocked.add(other.occupiedPlatformEdge ?? other.edge);
    }
  }
  return blocked;
}
function shortestDistance(state, start, goal, blockedNode = null, blockedEdges = new Set(), goalPlatformEdges = null) {
  if (start === goal) return 0;
  const queue = [{ node: start, distance: 0 }];
  const visited = new Set([start]);
  while (queue.length > 0) {
    const current = queue.shift();
    for (const edge of state.edges) {
      if (blockedEdges.has(edge)) continue;
      const [a, b] = edge.split("|");
      const next = a === current.node ? b : b === current.node ? a : null;
      if (!next || next === blockedNode || visited.has(next)) continue;
      if (next === goal && goalPlatformEdges && !goalPlatformEdges.has(edge)) continue;
      if (next === goal) return current.distance + 1;
      visited.add(next);
      queue.push({ node: next, distance: current.distance + 1 });
    }
  }
  return Infinity;
}
function getBranchNeighbor(state, node) {
  const current = parseNode(node);
  return getNeighbors(state, node).filter(next => {
    const point = parseNode(next);
    return Math.abs(point.x - current.x) === 1 && Math.abs(point.y - current.y) === 1;
  });
}
function getTurnoutAxis(node, mainNeighbors) {
  const current = parseNode(node);
  if (mainNeighbors.length !== 2) return null;
  const points = mainNeighbors.map(parseNode);
  if (points.every(point => point.y === current.y)) return "x";
  if (points.every(point => point.x === current.x)) return "y";
  return null;
}
function chooseBestNeighbor(state, candidates, target, blockedNode, blockedEdges, goalPlatformEdges) {
  return candidates.map(node => ({
    node,
    distance: shortestDistance(state, node, target, blockedNode, blockedEdges, goalPlatformEdges)
  })).filter(item => Number.isFinite(item.distance)).sort((a, b) => a.distance - b.distance)[0]?.node ?? null;
}
function getStationForTarget(stage, train, requiredStop) {
  if (requiredStop) return stage.stations.find(station => station.id === requiredStop.id) ?? null;
  return stage.stations.find(station => station.node === train.target) ?? null;
}
function getPlatformEdgesForStation(state, station, blockedEdges, requiredEdge = null) {
  if (!station) return null;
  return new Set(state.platforms.filter(platform =>
    platform.stationId === station.id && !blockedEdges.has(platform.edge) && (!requiredEdge || platform.edge === requiredEdge)
  ).map(platform => platform.edge));
}
function getNextNode(state, train, stage) {
  const currentNode = train.toNode;
  const previousNode = train.fromNode;
  const requiredStop = getNextRequiredStop(train);
  const target = getRouteTarget(train);
  if (currentNode === train.target && !requiredStop) return { arrived: true };
  if (currentNode === target) {
    return { gameOver: true, reason: `${train.label}が経由駅に停車できませんでした。` };
  }
  const neighbors = getNeighbors(state, currentNode);
  if (neighbors.length === 0) {
    return { gameOver: true, reason: `${train.label}の前方で線路が途切れ、運行不能になりました。` };
  }
  const blockedEdges = getBlockedEdges(state, train);
  const station = getStationForTarget(stage, train, requiredStop);
  const requiredPlatformEdge = station && !requiredStop ? train.targetPlatformEdge : null;
  const allGoalPlatforms = station
    ? new Set(state.platforms.filter(platform => platform.stationId === station.id && (!requiredPlatformEdge || platform.edge === requiredPlatformEdge)).map(platform => platform.edge))
    : null;
  const freeGoalPlatforms = getPlatformEdgesForStation(state, station, blockedEdges, requiredPlatformEdge);
  if (allGoalPlatforms?.size && freeGoalPlatforms?.size === 0) {
    return { wait: true, reason: `${station.name}のホームが使用中です。` };
  }
  const goalPlatformEdges = freeGoalPlatforms?.size ? freeGoalPlatforms : null;
  const noRouteResult = () => {
    const routeWithoutBlocks = shortestDistance(state, currentNode, target, null, new Set(), goalPlatformEdges);
    return Number.isFinite(routeWithoutBlocks)
      ? { wait: true, reason: `${train.label}の進路上がふさがっています。` }
      : { gameOver: true, reason: `${train.label}の前方で目的地へ続く線路がありません。` };
  };
  if (getSwitchNodes(state).includes(currentNode)) {
    const branchNeighbors = getBranchNeighbor(state, currentNode);

    if (branchNeighbors.length === 1) {
      const branchNode = branchNeighbors[0];
      const mainNeighbors = neighbors.filter(node => node !== branchNode);
      const axis = getTurnoutAxis(currentNode, mainNeighbors);

      if (axis && mainNeighbors.length === 2) {
        const setting = state.switches[currentNode] ?? "main";
        if (previousNode === branchNode) {
          if (setting === "main") {
            return {
              gameOver: true,
              reason: `${train.label}が分岐側から直進状態の分岐器に進入し、脱線しました。`
            };
          }

          const next = chooseBestNeighbor(
            state,
            mainNeighbors,
            target,
            currentNode,
            blockedEdges,
            goalPlatformEdges
          );

          return next ? { node: next } : noRouteResult();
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

          const branchDistance = shortestDistance(
            state,
            branchNode,
            target,
            currentNode,
            new Set(),
            goalPlatformEdges
          );

          const mainRoutes = mainNeighbors
            .filter(node => node !== previousNode)
            .map(node => ({
              node,
              distance: shortestDistance(
                state,
                node,
                target,
                currentNode,
                new Set(),
                goalPlatformEdges
              )
            }))
            .filter(item => Number.isFinite(item.distance))
            .sort((a, b) => a.distance - b.distance);

          const mainDistance = mainRoutes[0]?.distance ?? Infinity;

          const shouldUseBranch = branchDistance < mainDistance;

          if (shouldUseBranch) {
            if (approachDirection !== branchDirection) {
              return {
                gameOver: true,
                reason: `${train.label}が分岐器の不正な方向から進入し、脱線しました。`
              };
            }

            if (setting !== "branch") {
              return {
                gameOver: true,
                reason: `${train.label}が分岐側へ進入しようとしましたが、分岐器が直進側だったため脱線しました。`
              };
            }

            if (
              blockedEdges.has(edgeKey(currentNode, branchNode)) ||
              !Number.isFinite(shortestDistance(
                state,
                branchNode,
                target,
                currentNode,
                blockedEdges,
                goalPlatformEdges
              ))
            ) {
              return noRouteResult();
            }

            return { node: branchNode };
          }

          if (Number.isFinite(mainDistance)) {
            if (setting !== "main") {
              return {
                gameOver: true,
                reason: `${train.label}が直進しようとしましたが、分岐器が分岐側だったため脱線しました。`
              };
            }

            const next = chooseBestNeighbor(
              state,
              mainNeighbors.filter(node => node !== previousNode),
              target,
              currentNode,
              blockedEdges,
              goalPlatformEdges
            );

            return next ? { node: next } : noRouteResult();
          }

          return noRouteResult();
        }
      }
    }
  }
  const candidates = neighbors.filter(node => node !== previousNode);
  const next = chooseBestNeighbor(state, candidates, target, currentNode, blockedEdges, goalPlatformEdges);
  return next ? { node: next } : noRouteResult();
}
function finishWithDerailment(state, train, reason) {
  train.status = "crashed";
  train.motionState = "脱線";
  state.collisionCount++;
  state.elapsedTicks++;
  return { gameOver: true, allArrived: false, reason, waitingCount: 0 };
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
  return { gameOver: true, allArrived: false, reason, waitingCount: 0 };
}
function getPlatformForEdge(state, edge, stationId = null) {
  return state.platforms.find(platform => platform.edge === edge && (!stationId || platform.stationId === stationId)) ?? null;
}
function getPlatformStation(state, stage, edge, train) {
  const platform = getPlatformForEdge(state, edge);
  if (!platform) return null;
  const station = stage.stations.find(item => item.id === platform.stationId);
  if (!station || station.type !== "intermediate" || train.visitedStops.includes(station.id)) return null;
  return station;
}
function moveTrain(train, nextNode, nextEdge, state, stage) {
  const requiredStop = getNextRequiredStop(train);
  const reachedRequiredStop = requiredStop && nextNode === requiredStop.node;
  train.fromNode = train.toNode;
  train.toNode = nextNode;
  train.edge = nextEdge;
  train.steps++;
  if (train.toNode === train.target && !requiredStop) {
    train.status = "arrived";
    train.motionState = "到着";
    const targetStation = stage.stations.find(station => station.node === train.target);
    train.occupiedPlatformEdge = targetStation && getPlatformForEdge(state, nextEdge, targetStation.id) ? nextEdge : null;
    return;
  }
  const requiredStation = reachedRequiredStop ? stage.stations.find(station => station.id === requiredStop.id) : null;
  const platformStation = getPlatformStation(state, stage, nextEdge, train);
  const station = requiredStation ?? platformStation;
  if (station) {
    const platform = getPlatformForEdge(state, nextEdge, station.id);
    train.status = "stopped";
    train.motionState = "停車中";
    train.stopRemaining = station.stopTicks ?? stage.stopTicks ?? 6;
    train.stoppedAt = station.id;
    train.occupiedPlatformEdge = platform?.edge ?? null;
    if (!train.visitedStops.includes(station.id)) train.visitedStops.push(station.id);
    return;
  }
  train.occupiedPlatformEdge = null;
  train.motionState = "走行中";
}
function hasSeparatePlatforms(state, firstMove, secondMove) {
  const firstPlatform = getPlatformForEdge(state, firstMove.edge);
  const secondPlatform = getPlatformForEdge(state, secondMove.edge);
  if (!firstPlatform || !secondPlatform) return false;
  return firstPlatform.stationId === secondPlatform.stationId && firstPlatform.edge !== secondPlatform.edge;
}
export function tickTrains(state, stage) {
  const plans = new Map();
  let waitingCount = 0;
  for (const train of state.trains) {
    if (train.status === "arrived" || train.status === "crashed") continue;
    if (train.status === "stopped") {
      train.stopRemaining--;
      if (train.stopRemaining <= 0) {
        train.status = "running";
        train.motionState = "発車";
        train.stoppedAt = null;
        train.occupiedPlatformEdge = null;
      } else {
        train.motionState = "停車中";
      }
      continue;
    }
    if (train.delayRemaining > 0) {
      train.delayRemaining--;
      train.motionState = "発車待ち";
      waitingCount++;
      continue;
    }
    const route = getNextNode(state, train, stage);
    if (route.gameOver) return finishWithDerailment(state, train, route.reason);
    if (route.wait) {
      train.motionState = route.reason ?? "進路待ち";
      waitingCount++;
      continue;
    }
    if (route.arrived) {
      train.status = "arrived";
      train.motionState = "到着";
      continue;
    }
    const nextNode = route.node;
    const nextEdge = edgeKey(train.toNode, nextNode);
    if (!state.edges.includes(nextEdge)) {
      return finishWithDerailment(state, train, `${train.label}が線路のない場所へ進もうとして脱線しました。`);
    }
    const signal = state.signals.find(item => item.edge === nextEdge && item.from === train.toNode && item.to === nextNode);
    if (signal && signal.aspect === "red") {
      train.motionState = "停止信号";
      waitingCount++;
      continue;
    }
    plans.set(train.id, { train, nextNode, edge: nextEdge });
    train.motionState = "走行中";
  }
  let moving = [...plans.values()];
  for (let i = 0; i < moving.length; i++) {
    for (let j = i + 1; j < moving.length; j++) {
      const a = moving[i];
      const b = moving[j];
      if (a.edge === b.train.edge && b.edge === a.train.edge) {
        return finishWithCollision(
          state,
          [a.train, b.train],
          `${a.train.label}と${b.train.label}が互いの線路区間へ進入し、衝突しました。`,
          [a, b]
        );
      }
    }
  }
  while (true) {
    const movingIds = new Set(moving.map(move => move.train.id));
    const blockedMoves = moving.filter(move =>
      state.trains.some(other =>
        other.id !== move.train.id &&
        other.status !== "crashed" &&
        !movingIds.has(other.id) &&
        move.edge === (other.occupiedPlatformEdge ?? other.edge)
      )
    );
    if (blockedMoves.length === 0) break;
    const blockedIds = new Set(blockedMoves.map(move => move.train.id));
    for (const move of blockedMoves) {
        move.train.motionState = "進路上がふさがっています。";
        waitingCount++;
      }
      moving = moving.filter(move => !blockedIds.has(move.train.id));
    }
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

      if (a.nextNode === b.nextNode && !hasSeparatePlatforms(state, a, b)) {
        return finishWithCollision(
          state,
          [a.train, b.train],
          `${a.train.label}と${b.train.label}が同じ場所に同時に進入し、衝突しました。`,
          [a, b]
        );
      }
    }
  }
  for (const move of moving) moveTrain(move.train, move.nextNode, move.edge, state, stage);
  state.elapsedTicks++;
  state.waitCount += waitingCount;
  return {
    gameOver: false,
    allArrived: state.trains.length > 0 && state.trains.every(train => train.status === "arrived"),
    waitingCount
  };
}