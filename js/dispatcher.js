import {
  getNeighbors,
  getSwitchNodes,
  edgeKey,
  parseNode
} from "./track.js";

export function createTrains(stage) {
  return stage.trains.map(train => ({
    id: train.id,
    label: train.label,
    position: train.start,
    previousPosition: null,
    target: train.target,
    status: "running",
    motionState: "発車待ち",
    steps: 0
  }));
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
function getDiagonalBranchNeighbors(state, node) {
  const current = parseNode(node);

  return getNeighbors(state, node).filter(next => {
    const point = parseNode(next);
    const edge = edgeKey(node, next);

    return (
      state.addedEdges.includes(edge) &&
      Math.abs(point.x - current.x) === 1 &&
      Math.abs(point.y - current.y) === 1
    );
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

function getNextNode(state, train) {
  const neighbors = getNeighbors(state, train.position);

  if (neighbors.length === 0) {
    return { node: null };
  }

  const current = parseNode(train.position);
  const previous = train.previousPosition;

  if (previous && getSwitchNodes(state).includes(train.position)) {
    const branchNeighbors = getDiagonalBranchNeighbors(
      state,
      train.position
    );

    if (branchNeighbors.length === 1) {
      const branchNode = branchNeighbors[0];
      const mainNeighbors = neighbors.filter(
        node => node !== branchNode
      );

      const axis = getTurnoutAxis(
        train.position,
        mainNeighbors
      );

      if (!axis) {
        return {
          gameOver: true,
          reason: `${train.label}が異常な分岐器に進入しました。`
        };
      }

      const branchDirection =
        Math.sign(parseNode(branchNode)[axis] - current[axis]);

      if (previous === branchNode) {
        if ((state.switches[train.position] ?? "main") !== "branch") {
          return {
            gameOver: true,
            reason: `${train.label}が直進側に開いた分岐器へ分岐線側から進入し、脱線しました。`
          };
        }
      
        const exits = mainNeighbors
          .map(node => ({
            node,
            distance: shortestDistance(state, node, train.target)
          }))
          .sort((a, b) => a.distance - b.distance);
      
        return {
          node: exits[0]?.node ?? null
        };
      }

      if (mainNeighbors.includes(previous)) {
        const previousPoint = parseNode(previous);
        const approachDirection =
          Math.sign(current[axis] - previousPoint[axis]);

        if (state.switches[train.position] === "branch") {
          // 分岐方向に進入する場合は分岐線へ
          if (approachDirection === branchDirection) {
            return { node: branchNode };
          }

          // 分岐器の開いていない側から進入した
          return {
            gameOver: true,
            reason: `${train.label}が分岐側に開いた分岐器へ逆方向から進入し、脱線しました。`
          };
        }

        // 直進側なら本線をそのまま進む
        return {
          node: mainNeighbors.find(node => node !== previous) ?? null
        };
      }
    }
  }

  const candidates = neighbors.filter(
    node => node !== previous
  );

  if (candidates.length === 0) {
    return { node: null };
  }

  const next = candidates
    .map(node => ({
      node,
      distance: shortestDistance(state, node, train.target)
    }))
    .sort((a, b) => a.distance - b.distance)[0].node;

  return { node: next };
}

function getTurnoutEntryError(state, fromNode, toNode, train) {
  if (!getSwitchNodes(state).includes(toNode)) {
    return null;
  }

  const neighbors = getNeighbors(state, toNode);
  const branchNeighbors = getDiagonalBranchNeighbors(state, toNode);

  if (branchNeighbors.length !== 1) return null;

  const branchNode = branchNeighbors[0];
  const mainNeighbors = neighbors.filter(
    node => node !== branchNode
  );

  const setting = state.switches[toNode] ?? "main";

  if (fromNode === branchNode) {
    if (setting !== "branch") {
      return `${train.label}が直進側に開いた分岐器へ分岐線側から進入し、脱線しました。`;
    }

    return null;
  }

  if (!mainNeighbors.includes(fromNode)) return null;
  if (setting !== "branch") return null;

  const axis = getTurnoutAxis(toNode, mainNeighbors);
  if (!axis) return null;

  const turnoutPoint = parseNode(toNode);
  const fromPoint = parseNode(fromNode);
  const branchPoint = parseNode(branchNode);

  const approachDirection =
    Math.sign(turnoutPoint[axis] - fromPoint[axis]);

  const branchDirection =
    Math.sign(branchPoint[axis] - turnoutPoint[axis]);

  if (approachDirection !== branchDirection) {
    return `${train.label}が分岐側に開いた分岐器へ逆方向から進入し、脱線しました。`;
  }

  return null;
}

function finishWithDerailment(state, train, reason, nextNode = null) {
  if (nextNode) {
    train.previousPosition = train.position;
    train.position = nextNode;
    train.steps++;
  }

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
    move.train.previousPosition = move.train.position;
    move.train.position = move.nextNode;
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

export function tickTrains(state) {
  const plans = new Map();
  let waitingCount = 0;

  for (const train of state.trains) {
    if (train.status !== "running") continue;

    const route = getNextNode(state, train);

    if (route.gameOver) {
      return finishWithDerailment(
        state,
        train,
        route.reason
      );
    }

    const nextNode = route.node;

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

    const turnoutError = getTurnoutEntryError(
      state,
      train.position,
      nextNode,
      train
    );

    if (turnoutError) {
      return finishWithDerailment(
        state,
        train,
        turnoutError,
        nextNode
      );
    }

    plans.set(train.id, nextNode);
    train.motionState = "走行中";
  }

  const activeTrains = state.trains.filter(
    train => train.status === "running" || train.status === "arrived"
  );

  for (let i = 0; i < activeTrains.length; i++) {
    for (let j = i + 1; j < activeTrains.length; j++) {
      const trainA = activeTrains[i];
      const trainB = activeTrains[j];

      const nextA = plans.get(trainA.id);
      const nextB = plans.get(trainB.id);

      // 同じマスに同時に進入する
      if (nextA && nextB && nextA === nextB) {
        return finishWithCollision(
          state,
          [trainA, trainB],
          `${trainA.label}と${trainB.label}が同じマス（${nextA}）に同時に進入し、正面衝突しました。`,
          [
            { train: trainA, nextNode: nextA },
            { train: trainB, nextNode: nextB }
          ]
        );
      }

      // 同じ線路区間を逆方向に通過する
      if (
        nextA &&
        nextB &&
        nextA === trainB.position &&
        nextB === trainA.position
      ) {
        return finishWithCollision(
          state,
          [trainA, trainB],
          `${trainA.label}と${trainB.label}が同じ線路区間を逆方向に進み、正面衝突しました。`
        );
      }

      // 停止中の列車がいるマスに進入する
      if (nextA && !nextB && nextA === trainB.position) {
        return finishWithCollision(
          state,
          [trainA, trainB],
          `${trainA.label}が停止中の${trainB.label}に衝突しました。`,
          [{ train: trainA, nextNode: nextA }]
        );
      }

      if (nextB && !nextA && nextB === trainA.position) {
        return finishWithCollision(
          state,
          [trainA, trainB],
          `${trainB.label}が停止中の${trainA.label}に衝突しました。`,
          [{ train: trainB, nextNode: nextB }]
        );
      }
    }
  }

  // 衝突がなければ列車を進める
  for (const train of state.trains) {
    if (!plans.has(train.id)) continue;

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

  state.elapsedTicks++;
  state.waitCount += waitingCount;

  return {
    allArrived:
      state.trains.length > 0 &&
      state.trains.every(train => train.status === "arrived"),
    waitingCount
  };
}