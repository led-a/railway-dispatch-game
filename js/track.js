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
  const connectedNodes = new Set();
  for (const edge of state.edges) {
    const [a, b] = edge.split("|");
    connectedNodes.add(a);
    connectedNodes.add(b);
  }
  return [...connectedNodes]
    .filter(node => getDegree(state, node) >= 3)
    .sort();
}
function syncSwitches(state) {
  const nextSwitches = {};
  for (const node of getSwitchNodes(state)) {
    nextSwitches[node] = state.switches?.[node] ?? "main";
  }
  state.switches = nextSwitches;
}
export function isBaseEdge(state, edge) {
  return !state.addedEdges.includes(edge);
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
  const isDiagonalBranch = Math.abs(dx) === 1 && Math.abs(dy) === 1;
  if (!isHorizontal && !isVertical && !isDiagonalBranch) {
    return {
      ok: false,
      message: "通常線路は縦・横に、分岐器は本線から斜め1区間で敷設してください。"
    };
  }
  let nodes = [];
  if (isDiagonalBranch) {
    const baseNodes = new Set();
    for (const edge of state.edges) {
      if (state.addedEdges.includes(edge)) continue;
      const [from, to] = edge.split("|");
      baseNodes.add(from);
      baseNodes.add(to);
    }
    const baseNode = [a, b].find(node => baseNodes.has(node));
    const branchNode = baseNode === a ? b : a;
    if (
      !baseNode ||
      baseNodes.has(branchNode) ||
      getDegree(state, baseNode) !== 2 ||
      getDegree(state, branchNode) > 1
    ) {
      return {
        ok: false,
        message: "斜め線路は、本線の途中と分岐側の線路端を接続してください。"
      };
    }
    nodes = [a, b];
  } else {
    const distance = Math.abs(dx) + Math.abs(dy);
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    for (let i = 0; i <= distance; i++) {
      nodes.push(
        nodeId(first.x + stepX * i, first.y + stepY * i)
      );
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
  if (state.addedEdges.length + newEdges.length > stage.limits.trackSegments) {
    return {
      ok: false,
      message: `追加線路の上限に達します。あと${stage.limits.trackSegments - state.addedEdges.length}区間敷設できます。`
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
  const simulatedState = {
    ...state,
    edges: [...state.edges, ...newEdges]
  };
  const existingSwitches = new Set(getSwitchNodes(state));
  for (const node of nodes) {
    const degree = getDegree(simulatedState, node);
    if (degree > 3) {
      return {
        ok: false,
        message: "1地点に接続できる線路は3方向までです。"
      };
    }
    if (
      degree === 3 &&
      !existingSwitches.has(node) &&
      !(isDiagonalBranch && node === a || isDiagonalBranch && node === b)
    ) {
      return {
        ok: false,
        message: "分岐器を作る接続は斜めにしてください。"
      };
    }
  }
  const turnoutCount = getSwitchNodes(simulatedState).length;
  if (turnoutCount > stage.limits.turnouts) {
    return {
      ok: false,
      message: `分岐器の上限は${stage.limits.turnouts}か所です。`
    };
  }
  state.edges.push(...newEdges);
  state.addedEdges.push(...newEdges);
  syncSwitches(state);
  return {
    ok: true,
    message: `${newEdges.length}区間の線路を敷設しました。`,
    added: newEdges.length
  };
}
export function addSignal(state, edge, stage) {
  if (!state.edges.includes(edge)) {
    return { ok: false, message: "線路がある場所に設置してください。" };
  }
  if (state.signals.some(signal => signal.edge === edge)) {
    return { ok: false, message: "その区間には既に信号機があります。" };
  }
  if (state.signals.length >= stage.limits.signals) {
    return { ok: false, message: "信号機の設置上限に達しています。" };
  }
  let index = 1;
  while (state.signals.some(signal => signal.id === `signal-${index}`)) {
    index++;
  }
  state.signals.push({
    id: `signal-${index}`,
    edge,
    aspect: "red"
  });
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
  syncSwitches(state);
  return { ok: true, message: "線路を撤去しました。" };
}
export function removeSignal(state, signalId) {
  const previousLength = state.signals.length;
  state.signals = state.signals.filter(signal => signal.id !== signalId);
  if (state.signals.length === previousLength) {
    return { ok: false, message: "信号機が見つかりません。" };
  }
  return { ok: true, message: "信号機を撤去しました。" };
}
function findPathUsingAddedEdges(state, start, goal) {
  const queue = [start];
  const previous = new Map();
  const visited = new Set([start]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === goal) {
      const path = [];
      let cursor = goal;
      while (cursor !== undefined) {
        path.unshift(cursor);
        cursor = previous.get(cursor);
      }
      return path;
    }
    for (const edge of state.addedEdges) {
      const [a, b] = edge.split("|");
      let next = null;
      if (a === current) next = b;
      if (b === current) next = a;
      if (!next || visited.has(next)) continue;
      visited.add(next);
      previous.set(next, current);
      queue.push(next);
    }
  }
  return null;
}
export function validateLayout(state, stage) {
  const errors = [];
  if (state.addedEdges.length > stage.limits.trackSegments) {
    errors.push("追加線路の上限を超えています。");
  }
  const turnoutNodes = getSwitchNodes(state);
  if (turnoutNodes.length > stage.limits.turnouts) {
    errors.push(`分岐器は${stage.limits.turnouts}か所までです。`);
  }
  const baseNodes = new Set();
  const addedEdgeSet = new Set(state.addedEdges);
  for (const edge of state.edges) {
    if (addedEdgeSet.has(edge)) continue;
    const [a, b] = edge.split("|");
    baseNodes.add(a);
    baseNodes.add(b);
  }
  const junctionsOnMainLine = turnoutNodes.filter(node => baseNodes.has(node));
  let hasPassingLoop = false;
  for (let i = 0; i < junctionsOnMainLine.length && !hasPassingLoop; i++) {
    for (let j = i + 1; j < junctionsOnMainLine.length; j++) {
      if (findPathUsingAddedEdges(state, junctionsOnMainLine[i], junctionsOnMainLine[j])) {
        hasPassingLoop = true;
        break;
      }
    }
  }
  if (!hasPassingLoop) {
    errors.push("既設線路上の異なる2地点を結ぶ待避線を完成させてください。接続する場所は自由です。");
  }
  if (state.signals.length > stage.limits.signals) {
    errors.push(`信号機は${stage.limits.signals}基までです。`);
  }
  return {
    ok: errors.length === 0,
    errors
  };
}
export function applySampleLayout(state, stage) {
  const path = [
    "2,3",
    "2,2",
    "2,1",
    "3,1",
    "4,1",
    "5,1",
    "6,1",
    "7,1",
    "8,1",
    "8,2",
    "8,3"
  ];
  const sampleEdges = [];
  for (let i = 0; i < path.length - 1; i++) {
    sampleEdges.push(edgeKey(path[i], path[i + 1]));
  }
  const missingEdges = sampleEdges.filter(edge => !state.edges.includes(edge));
  if (state.addedEdges.length + missingEdges.length > stage.limits.trackSegments) {
    return {
      ok: false,
      message: "現在の線路配置では見本を追加線路の上限内に配置できません。"
    };
  }
  const simulatedState = {
    ...state,
    edges: [...state.edges, ...missingEdges]
  };
  if (getSwitchNodes(simulatedState).length > stage.limits.turnouts) {
    return { ok: false, message: "見本を配置すると分岐器の上限を超えます。" };
  }
  state.edges.push(...missingEdges);
  state.addedEdges.push(...missingEdges);
  syncSwitches(state);
  if (state.switches["8,3"]) {
    state.switches["8,3"] = "branch";
  }
  return {
    ok: true,
    message: "見本の待避線を配置しました。信号機も設置できます。"
  };
}