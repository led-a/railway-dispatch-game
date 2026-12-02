import { GRID } from "./state.js";
export function nodeId(x, y) {
  return `${x},${y}`;
}
export function parseNode(id) {
  const [x, y] = id.split(",").map(Number);
  return { x, y };
}
export function edgeKey(a, b) {
  const first = parseNode(a);
  const second = parseNode(b);
  const comparison = first.y - second.y || first.x - second.x;
  return comparison <= 0 ? `${a}|${b}` : `${b}|${a}`;
}
export function getNeighbors(state, node) {
  const neighbors = [];
  for (const edge of state.edges) {
    const [a, b] = edge.split("|");
    if (a === node) neighbors.push(b);
    if (b === node) neighbors.push(a);
  }
  return neighbors;
}
export function getDegree(state, node) {
  return getNeighbors(state, node).length;
}
export function getSwitchNodes(state) {
  const nodes = new Set();
  for (const edge of state.edges) {
    const [a, b] = edge.split("|");
    nodes.add(a);
    nodes.add(b);
  }
  return [...nodes].filter(node => {
    const neighbors = getNeighbors(state, node);
    if (neighbors.length !== 3) return false;
    const current = parseNode(node);
    const diagonalCount = neighbors.filter(next => {
      const point = parseNode(next);
      return Math.abs(point.x - current.x) === 1 && Math.abs(point.y - current.y) === 1;
    }).length;
    return diagonalCount === 1;
  }).sort();
}
function syncSwitches(state) {
  const nextSwitches = {};
  for (const node of getSwitchNodes(state)) nextSwitches[node] = state.switches?.[node] ?? "main";
  state.switches = nextSwitches;
}
export function isBaseEdge(state, edge) {
  return state.baseEdges.includes(edge);
}
function isDiagonalEdge(a, b) {
  const first = parseNode(a);
  const second = parseNode(b);
  return Math.abs(first.x - second.x) === 1 && Math.abs(first.y - second.y) === 1;
}
function isStraightThroughNode(state, node) {
  const neighbors = getNeighbors(state, node);
  if (neighbors.length !== 2) return false;
  const current = parseNode(node);
  const [a, b] = neighbors.map(parseNode);
  const horizontal =
    a.y === current.y &&
    b.y === current.y &&
    (a.x - current.x) * (b.x - current.x) < 0;
  const vertical =
    a.x === current.x &&
    b.x === current.x &&
    (a.y - current.y) * (b.y - current.y) < 0;
  return horizontal || vertical;
}
export function getEdgeCost(edge, stage) {
  const [a, b] = edge.split("|");
  return isDiagonalEdge(a, b) ? stage.costs.diagonal : stage.costs.straight;
}
export function getTrackCost(edges, stage) {
  return edges.reduce((total, edge) => total + getEdgeCost(edge, stage), 0);
}
export function getRequiredPlatformCount(stage, station) {
  if (Number.isInteger(station.requiredPlatforms)) return station.requiredPlatforms;
  const arrivals = stage.trains.filter(train =>
    train.target === station.node || (train.viaStations ?? []).includes(station.id)
  ).length;
  return Math.max(1, arrivals);
}
export function getConstructionCost(state, stage) {
  const track = getTrackCost(state.addedEdges, stage);
  const turnouts = getSwitchNodes(state).length * stage.costs.turnout;
  const signals = state.signals.length * stage.costs.signal;
  const platforms = state.platforms.length * stage.costs.platform;
  return { track, turnouts, signals, platforms, total: track + turnouts + signals + platforms };
}
function hasRoute(state, start, goal) {
  const queue = [start];
  const visited = new Set([start]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === goal) return true;
    for (const next of getNeighbors(state, current)) {
      if (visited.has(next)) continue;
      visited.add(next);
      queue.push(next);
    }
  }
  return false;
}
function hasRouteAvoiding(state, start, goal, blockedNode) {
  if (start === blockedNode || goal === blockedNode) return false;
  const queue = [start];
  const visited = new Set([start]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === goal) return true;
    for (const next of getNeighbors(state, current)) {
      if (next === blockedNode || visited.has(next)) continue;
      visited.add(next);
      queue.push(next);
    }
  }
  return false;
}
function hasPlatformAccess(state, station, fromNode, requiredEdge = null) {
  return state.platforms.some(platform => {
    if (platform.stationId !== station.id || (requiredEdge && platform.edge !== requiredEdge)) return false;
    const [a, b] = platform.edge.split("|");
    const approachNode = station.node === a ? b : station.node === b ? a : null;
    return approachNode && hasRouteAvoiding(state, fromNode, approachNode, station.node);
  });
}
function checkBudget(state, stage) {
  const cost = getConstructionCost(state, stage);
  if (cost.total <= stage.budget) return null;
  return `建設コストが上限を超えます（${cost.total}/${stage.budget}）。`;
}
export function addTrackPath(state, a, b, stage) {
  if (!a || !b || a === b) {
    return { ok: false, message: "異なる2地点を選択してください。" };
  }

  const first = parseNode(a);
  const second = parseNode(b);
  const dx = second.x - first.x;
  const dy = second.y - first.y;

  const isHorizontal = dy === 0 && dx !== 0;
  const isVertical = dx === 0 && dy !== 0;
  const isDiagonal = Math.abs(dx) === 1 && Math.abs(dy) === 1;

  if (!isHorizontal && !isVertical && !isDiagonal) {
    return {
      ok: false,
      message: "通常線路は縦・横に、分岐器は斜め1区間で敷設してください。"
    };
  }

  const nodes = [];

  if (isDiagonal) {
    nodes.push(a, b);
  } else {
    const distance = Math.abs(dx) + Math.abs(dy);
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);

    for (let i = 0; i <= distance; i++) {
      nodes.push(
        nodeId(
          first.x + stepX * i,
          first.y + stepY * i
        )
      );
    }
  }

  for (const node of nodes) {
    const point = parseNode(node);

    if (
      point.x < 0 ||
      point.y < 0 ||
      point.x >= GRID.columns ||
      point.y >= GRID.rows
    ) {
      return {
        ok: false,
        message: "敷設範囲の外には線路を作れません。"
      };
    }
  }

  const newEdges = [];

  for (let i = 0; i < nodes.length - 1; i++) {
    const edge = edgeKey(nodes[i], nodes[i + 1]);

    if (!state.edges.includes(edge)) {
      newEdges.push(edge);
    }
  }

  if (newEdges.length === 0) {
    return {
      ok: false,
      message: "選択した区間には既に線路があります。"
    };
  }

  const existingNodes = new Set();

  for (const edge of state.edges) {
    const [from, to] = edge.split("|");
    existingNodes.add(from);
    existingNodes.add(to);
  }

  if (!nodes.some(node => existingNodes.has(node))) {
    return {
      ok: false,
      message: "既存の線路につながるように敷設してください。"
    };
  }

  // 斜め線路の接続条件
  if (isDiagonal) {
    const [firstNode, secondNode] = nodes;

    const firstDegree = getDegree(state, firstNode);
    const secondDegree = getDegree(state, secondNode);

    // 本線の途中と線路端を接続する通常の分岐
    const normalBranch =
      (firstDegree === 2 && secondDegree <= 1) ||
      (secondDegree === 2 && firstDegree <= 1);

    // 2本の直線区間を接続する渡線
    const crossover =
      firstDegree === 2 &&
      secondDegree === 2 &&
      isStraightThroughNode(state, firstNode) &&
      isStraightThroughNode(state, secondNode);

    if (!normalBranch && !crossover) {
      return {
        ok: false,
        message: "斜め線路は本線の途中と線路端、または2本の直線区間どうしを接続してください。"
      };
    }
  }

  const simulatedState = {
    ...state,
    edges: [...state.edges, ...newEdges],
    addedEdges: [...state.addedEdges, ...newEdges]
  };

  for (const node of nodes) {
    const degree = getDegree(simulatedState, node);

    if (degree > 3) {
      return {
        ok: false,
        message: "1地点に接続できる線路は3方向までです。"
      };
    }

    if (degree === 3 && getDegree(state, node) < 3) {
      const hasDiagonal = simulatedState.edges.some(edge => {
        const [from, to] = edge.split("|");
        return (
          (from === node || to === node) &&
          isDiagonalEdge(from, to)
        );
      });

      if (!hasDiagonal) {
        return {
          ok: false,
          message: "分岐器を作る線路は斜めに敷設してください。"
        };
      }
    }
  }

  const budgetError = checkBudget(simulatedState, stage);

  if (budgetError) {
    return { ok: false, message: budgetError };
  }

  state.edges.push(...newEdges);
  state.addedEdges.push(...newEdges);

  syncSwitches(state);

  return {
    ok: true,
    message: `${newEdges.length}区間の線路を敷設しました。`
  };
}
export function addPlatform(state, edge, stage) {
  if (!state.edges.includes(edge)) return { ok: false, message: "線路がある場所を選択してください。" };
  const [a, b] = edge.split("|");
  const station = state.stations.find(item => item.node === a || item.node === b);
  if (!station) return { ok: false, message: "ホームは駅に接する線路に設置してください。" };
  if (state.platforms.some(item => item.stationId === station.id && item.edge === edge)) {
    return { ok: false, message: `${station.name}のこの線路には既にホームがあります。別の接続線路を選んでください。` };
  }
  const nextPlatforms = [...state.platforms, { stationId: station.id, edge }];
  const simulatedState = { ...state, platforms: nextPlatforms };
  const budgetError = checkBudget(simulatedState, stage);
  if (budgetError) return { ok: false, message: budgetError };
  state.platforms = nextPlatforms;
  const platformNumber = nextPlatforms.filter(item => item.stationId === station.id).length;
  return { ok: true, message: `${station.name}に${platformNumber}番ホームを設置しました。` };
}
export function removePlatform(state, edge) {
  const previousLength = state.platforms.length;
  state.platforms = state.platforms.filter(platform => platform.edge !== edge);
  if (state.platforms.length === previousLength) return { ok: false, message: "この線路にはホームがありません。" };
  return { ok: true, message: "ホームを撤去しました。" };
}
export function addSignal(state, edge, stage) {
  if (!state.edges.includes(edge)) return { ok: false, message: "線路がある場所に設置してください。" };
  const [a, b] = edge.split("|");
  const existing = state.signals.filter(signal => signal.edge === edge);
  if (existing.length >= 2) return { ok: false, message: "この区間には両方向の信号機が設置済みです。" };
  let index = 1;
  while (state.signals.some(signal => signal.id === `signal-${index}`)) index++;
  const from = existing.length === 0 ? a : b;
  const to = existing.length === 0 ? b : a;
  const nextSignals = [...state.signals, { id: `signal-${index}`, edge, from, to, aspect: "red" }];
  const simulatedState = { ...state, signals: nextSignals };
  const budgetError = checkBudget(simulatedState, stage);
  if (budgetError) return { ok: false, message: budgetError };
  state.signals = nextSignals;
  return {
    ok: true,
    message: `${from} → ${to}方向の信号機を設置しました。反対方向も設置するには同じ線路をもう一度タップしてください。`
  };
}
export function removeTrackEdge(state, edge) {
  if (!state.addedEdges.includes(edge)) return { ok: false, message: "既設線路は撤去できません。" };
  state.addedEdges = state.addedEdges.filter(item => item !== edge);
  state.edges = state.edges.filter(item => item !== edge);
  state.signals = state.signals.filter(signal => signal.edge !== edge);
  state.platforms = state.platforms.filter(platform => platform.edge !== edge);
  syncSwitches(state);
  return { ok: true, message: "線路を撤去しました。関連するホームと信号機も撤去しました。" };
}
export function removeSignal(state, signalId) {
  const previousLength = state.signals.length;
  state.signals = state.signals.filter(signal => signal.id !== signalId);
  if (state.signals.length === previousLength) return { ok: false, message: "信号機が見つかりません。" };
  return { ok: true, message: "信号機を撤去しました。" };
}
export function applySampleLayout(state, stage) {
  const sampleEdges = stage.sampleEdges ?? [];
  if (sampleEdges.length === 0) return { ok: false, message: "このステージには見本の配線がありません。" };
  const missingEdges = sampleEdges.filter(edge => !state.edges.includes(edge));
  const simulatedState = {
    ...state,
    edges: [...state.edges, ...missingEdges],
    addedEdges: [...state.addedEdges, ...missingEdges]
  };
  for (const edge of simulatedState.edges) {
    const [a, b] = edge.split("|");
    if (getDegree(simulatedState, a) > 3 || getDegree(simulatedState, b) > 3) {
      return { ok: false, message: "見本の配線が線路の接続上限を超えます。" };
    }
  }
  const budgetError = checkBudget(simulatedState, stage);
  if (budgetError) return { ok: false, message: budgetError };
  state.edges.push(...missingEdges);
  state.addedEdges.push(...missingEdges);
  syncSwitches(state);
  return { ok: true, message: "見本の配線を配置しました。ホームと必要な信号機を設置してください。" };
}
export function validateLayout(state, stage) {
  const errors = [];
  const cost = getConstructionCost(state, stage);
  if (cost.total > stage.budget) errors.push(`建設コストが上限を超えています（${cost.total}/${stage.budget}）。`);
  for (const station of stage.stations) {
    const count = state.platforms.filter(platform => platform.stationId === station.id && state.edges.includes(platform.edge)).length;
    const required = getRequiredPlatformCount(stage, station);
    if (count < required) errors.push(`${station.name}のホームが不足しています（${count}/${required}）。別々の線路にホームを設置してください。`);
  }
  if (stage.signalRequirement) {
    const requirement = stage.signalRequirement;

    for (const direction of requirement.directions) {
      const hasSignal = state.signals.some(signal => {
        if (!requirement.zoneEdges.includes(signal.edge)) return false;

        const from = parseNode(signal.from);
        const to = parseNode(signal.to);

        if (direction === "east") return to.x > from.x;
        if (direction === "west") return to.x < from.x;
        return false;
      });

      if (!hasSignal) {
        errors.push(`中央の単線区間の好きな位置に${direction === "east" ? "東" : "西"}向きの信号機を1基設置してください。`);
      }
    }
  }
  for (const requiredEdge of stage.requiredSignals ?? []) {
    const [a, b] = requiredEdge.split("|");
    for (const [from, to] of [[a, b], [b, a]]) {
      if (!state.signals.some(signal => signal.edge === requiredEdge && signal.from === from && signal.to === to)) {
        errors.push(`指定区間「${requiredEdge.replace("|", "－")}」に${from}→${to}方向の信号機を設置してください。同じ線路を2回タップすると両方向に設置できます。`);
      }
    }
  }
  for (const train of stage.trains) {
    const startEdge = edgeKey(train.startEdge[0], train.startEdge[1]);
    if (!state.edges.includes(startEdge)) {
      errors.push(`${train.label}の出発線路がありません。`);
      continue;
    }
    let currentNode = train.startEdge[1];
    for (const stationId of train.viaStations ?? []) {
      const station = stage.stations.find(item => item.id === stationId);
      if (!station) continue;
      if (!hasRoute(state, currentNode, station.node)) errors.push(`${train.label}の経由駅「${station.name}」まで線路がつながっていません。`);
      if (!hasPlatformAccess(state, station, currentNode)) errors.push(`${train.label}が経由駅「${station.name}」に入れるホームがありません。駅に接する線路へホームを設置してください。`);
      currentNode = station.node;
    }
    if (!hasRoute(state, currentNode, train.target)) errors.push(`${train.label}の目的地まで線路がつながっていません。`);
    const targetStation = stage.stations.find(station => station.node === train.target);
    if (targetStation && !hasPlatformAccess(state, targetStation, currentNode, train.targetPlatformEdge ?? null)) {
      errors.push(`${train.label}が${targetStation.name}に入れるホームがありません。指定された到着線路にホームを設置してください。`);
    }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)] };
}