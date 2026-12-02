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
  return [...nodes].filter(node => getDegree(state, node) >= 3).sort();
}
function syncSwitches(state) {
  const nextSwitches = {};
  for (const node of getSwitchNodes(state)) {
    nextSwitches[node] = state.switches?.[node] ?? "main";
  }
  state.switches = nextSwitches;
}
export function isBaseEdge(state, edge) {
  return state.baseEdges.includes(edge);
}
function isDiagonalEdge(a, b) {
  const first = parseNode(a);
  const second = parseNode(b);
  return Math.abs(first.x - second.x) === 1 &&
    Math.abs(first.y - second.y) === 1;
}
export function getEdgeCost(edge, stage) {
  const [a, b] = edge.split("|");
  return isDiagonalEdge(a, b)
    ? stage.costs.diagonal
    : stage.costs.straight;
}
export function getTrackCost(edges, stage) {
  return edges.reduce((total, edge) => total + getEdgeCost(edge, stage), 0);
}
export function getConstructionCost(state, stage) {
  const track = getTrackCost(state.addedEdges, stage);
  const turnouts = getSwitchNodes(state).length * stage.costs.turnout;
  const signals = state.signals.length * stage.costs.signal;
  const platforms = state.platforms.length * stage.costs.platform;
  return {
    track,
    turnouts,
    signals,
    platforms,
    total: track + turnouts + signals + platforms
  };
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
function checkBudget(state, stage) {
  const cost = getConstructionCost(state, stage);
  if (cost.total <= stage.budget) return null;
  return `建設コストが上限を超えます。必要コストは${cost.total}、残り予算は${stage.budget - getConstructionCost(state, stage).total + cost.total}です。`;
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
      nodes.push(nodeId(first.x + stepX * i, first.y + stepY * i));
    }
  }
  for (const node of nodes) {
    const point = parseNode(node);
    if (point.x < 0 || point.y < 0 || point.x >= 11 || point.y >= 7) {
      return { ok: false, message: "敷設範囲の外には線路を作れません。" };
    }
  }
  const newEdges = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const edge = edgeKey(nodes[i], nodes[i + 1]);
    if (!state.edges.includes(edge)) newEdges.push(edge);
  }
  if (newEdges.length === 0) {
    return { ok: false, message: "選択した区間には既に線路があります。" };
  }
  const existingNodes = new Set();
  for (const edge of state.edges) {
    const [from, to] = edge.split("|");
    existingNodes.add(from);
    existingNodes.add(to);
  }
  if (!nodes.some(node => existingNodes.has(node))) {
    return { ok: false, message: "既存の線路につながるように敷設してください。" };
  }
  if (isDiagonal) {
    const baseNode = nodes.find(node => getDegree(state, node) === 2);
    const branchNode = nodes.find(node => node !== baseNode);
    if (!baseNode || getDegree(state, branchNode) > 1) {
      return {
        ok: false,
        message: "斜め線路は本線の途中と分岐側の線路端を接続してください。"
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
      return { ok: false, message: "1地点に接続できる線路は3方向までです。" };
    }
    if (degree === 3 && getDegree(state, node) < 3) {
      const hasDiagonal = newEdges.some(edge => {
        const [from, to] = edge.split("|");
        return (from === node || to === node) && isDiagonalEdge(from, to);
      });
      if (!hasDiagonal) {
        return { ok: false, message: "分岐器を作る線路は斜めに敷設してください。" };
      }
    }
  }
  const budgetError = checkBudget(simulatedState, stage);
  if (budgetError) return { ok: false, message: budgetError };
  state.edges.push(...newEdges);
  state.addedEdges.push(...newEdges);
  syncSwitches(state);
  return {
    ok: true,
    message: `${newEdges.length}区間の線路を敷設しました。`
  };
}
export function addPlatform(state, edge, stage) {
  if (!state.edges.includes(edge)) {
    return { ok: false, message: "線路がある場所を選択してください。" };
  }
  const [a, b] = edge.split("|");
  const station = state.stations.find(item => item.node === a || item.node === b);
  if (!station) {
    return { ok: false, message: "駅に接する線路を選択してください。" };
  }
  if (state.platforms.some(item => item.stationId === station.id && item.edge === edge)) {
    return { ok: false, message: "この駅には既にホームが設置されています。" };
  }
  const nextPlatforms = [
    ...state.platforms.filter(item => item.stationId !== station.id),
    { stationId: station.id, edge }
  ];
  const simulatedState = { ...state, platforms: nextPlatforms };
  const budgetError = checkBudget(simulatedState, stage);
  if (budgetError) return { ok: false, message: budgetError };
  state.platforms = nextPlatforms;
  return {
    ok: true,
    message: `${station.name}にホームを設置しました。`
  };
}
export function removePlatform(state, edge) {
  const previousLength = state.platforms.length;
  state.platforms = state.platforms.filter(platform => platform.edge !== edge);
  if (state.platforms.length === previousLength) {
    return { ok: false, message: "この線路にはホームがありません。" };
  }
  return { ok: true, message: "ホームを撤去しました。" };
}
export function addSignal(state, edge, stage) {
  if (!state.edges.includes(edge)) {
    return { ok: false, message: "線路がある場所に設置してください。" };
  }
  if (state.signals.some(signal => signal.edge === edge)) {
    return { ok: false, message: "その区間には既に信号機があります。" };
  }
  let index = 1;
  while (state.signals.some(signal => signal.id === `signal-${index}`)) index++;
  const nextSignals = [
    ...state.signals,
    { id: `signal-${index}`, edge, aspect: "red" }
  ];
  const simulatedState = { ...state, signals: nextSignals };
  const budgetError = checkBudget(simulatedState, stage);
  if (budgetError) return { ok: false, message: budgetError };
  state.signals = nextSignals;
  return {
    ok: true,
    message: "信号機を設置しました。初期状態は停止です。"
  };
}
export function removeTrackEdge(state, edge) {
  if (!state.addedEdges.includes(edge)) {
    return { ok: false, message: "既設線路は撤去できません。" };
  }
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
  if (state.signals.length === previousLength) {
    return { ok: false, message: "信号機が見つかりません。" };
  }
  return { ok: true, message: "信号機を撤去しました。" };
}
function getSampleEdges() {
  const path = ["2,3", "3,2", "4,2", "5,2", "6,2", "7,2", "8,3"];
  const edges = [];
  for (let i = 0; i < path.length - 1; i++) {
    edges.push(edgeKey(path[i], path[i + 1]));
  }
  edges.push(edgeKey("4,3", "5,3"));
  return edges;
}
export function applySampleLayout(state, stage) {
  const missingEdges = getSampleEdges().filter(edge => !state.edges.includes(edge));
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
  return { ok: true, message: "見本の配線を配置しました。各駅のホームを設置してください。" };
}
export function validateLayout(state, stage) {
  const errors = [];
  const cost = getConstructionCost(state, stage);
  if (cost.total > stage.budget) {
    errors.push(`建設コストが上限を超えています（${cost.total}/${stage.budget}）。`);
  }
  for (const train of stage.trains) {
    const startEdge = edgeKey(
      train.startEdge[0],
      train.startEdge[1]
    );
  
    if (!state.edges.includes(startEdge)) {
      errors.push(`${train.label}の出発線路がありません。`);
    }
  
    let currentNode = train.startEdge[1];
  
    for (const stationId of train.viaStations ?? []) {
      const station = stage.stations.find(
        item => item.id === stationId
      );
  
      if (!station) continue;
  
      if (!hasRoute(state, currentNode, station.node)) {
        errors.push(
          `${train.label}の経由駅「${station.name}」まで線路がつながっていません。`
        );
      }
  
      currentNode = station.node;
    }
  
    if (!hasRoute(state, currentNode, train.target)) {
      errors.push(
        `${train.label}の目的地まで線路がつながっていません。`
      );
    }
  }
  for (const train of stage.trains) {
    const startEdge = edgeKey(train.startEdge[0], train.startEdge[1]);
    if (!state.edges.includes(startEdge)) {
      errors.push(`${train.label}の出発線路がありません。`);
    }
    if (!hasRoute(state, train.startEdge[1], train.target)) {
      errors.push(`${train.label}の目的地まで線路がつながっていません。`);
    }
  }
  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)]
  };
}