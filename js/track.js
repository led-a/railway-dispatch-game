import { SWITCH_NODES } from "./state.js";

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

  const comparison =
    first.y - second.y ||
    first.x - second.x;

  return comparison <= 0
    ? `${a}|${b}`
    : `${b}|${a}`;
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
  const result = [];

  const connectedNodes = new Set();

  for (const edge of state.edges) {
    const [a, b] = edge.split("|");
    connectedNodes.add(a);
    connectedNodes.add(b);
  }

  for (const node of connectedNodes) {
    if (getDegree(state, node) >= 3) {
      result.push(node);
    }
  }

  return result.sort();
}

export function isBaseEdge(state, edge) {
  return !state.addedEdges.includes(edge);
}

export function addTrackEdge(state, a, b, stage) {
  if (!a || !b || a === b) {
    return { ok: false, message: "2つの地点を選択してください。" };
  }

  const first = parseNode(a);
  const second = parseNode(b);

  const distance =
    Math.abs(first.x - second.x) +
    Math.abs(first.y - second.y);

  if (distance !== 1) {
    return {
      ok: false,
      message: "線路は隣り合う地点同士にしか敷設できません。"
    };
  }

  const key = edgeKey(a, b);

  if (state.edges.includes(key)) {
    return { ok: false, message: "その区間には既に線路があります。" };
  }

  if (state.addedEdges.length >= stage.limits.trackSegments) {
    return { ok: false, message: "追加線路の上限に達しています。" };
  }

  if (
    getDegree(state, a) === 0 &&
    getDegree(state, b) === 0
  ) {
    return {
      ok: false,
      message: "既存の線路につながるように敷設してください。"
    };
  }

  if (
    getDegree(state, a) >= 3 ||
    getDegree(state, b) >= 3
  ) {
    return {
      ok: false,
      message: "これ以上分岐できない地点です。"
    };
  }

  const currentTurnouts = getSwitchNodes(state).length;
  let newTurnouts = 0;

  if (getDegree(state, a) === 2) newTurnouts++;
  if (getDegree(state, b) === 2) newTurnouts++;

  if (currentTurnouts + newTurnouts > stage.limits.turnouts) {
    return {
      ok: false,
      message: "分岐器の上限に達するため、この線路は敷設できません。"
    };
  }

  state.edges.push(key);
  state.addedEdges.push(key);

  return { ok: true, message: "線路を敷設しました。" };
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

  const id = `signal-${state.signals.length + 1}`;

  state.signals.push({
    id,
    edge,
    aspect: "red"
  });

  return { ok: true, message: "信号機を設置しました。初期状態は停止です。" };
}

export function removeTrackEdge(state, edge) {
  if (!state.addedEdges.includes(edge)) {
    return {
      ok: false,
      message: "既設線路は撤去できません。"
    };
  }

  state.addedEdges = state.addedEdges.filter(item => item !== edge);
  state.edges = state.edges.filter(item => item !== edge);
  state.signals = state.signals.filter(signal => signal.edge !== edge);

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

  if (turnoutNodes.length !== stage.limits.turnouts) {
    errors.push(
      `分岐器を${stage.limits.turnouts}か所設置してください。現在は${turnoutNodes.length}か所です。`
    );
  }

  for (const node of Object.values(SWITCH_NODES)) {
    if (getDegree(state, node) !== 3) {
      errors.push(`分岐器の位置 ${node} に線路を接続してください。`);
    }
  }

  const loopPath = findPathUsingAddedEdges(
    state,
    "2,2",
    "8,2"
  );

  if (!loopPath) {
    errors.push("左右の分岐器をつなぐ待避線が完成していません。");
  }

  if (state.signals.length < stage.requiredSignals) {
    errors.push(
      `信号機を最低${stage.requiredSignals}基設置してください。`
    );
  }

  if (state.signals.length > stage.limits.signals) {
    errors.push("信号機の上限を超えています。");
  }

  return {
    ok: errors.length === 0,
    errors
  };
}

export function applySampleLayout(state, stage) {
  const path = [];

  path.push("2,3");
  path.push("2,2");
  path.push("2,1");

  for (let x = 3; x <= 8; x++) {
    path.push(`${x},1`);
  }

  path.push("8,2");
  path.push("8,3");

  const sampleEdges = [];

  for (let i = 0; i < path.length - 1; i++) {
    sampleEdges.push(edgeKey(path[i], path[i + 1]));
  }

  if (sampleEdges.length > stage.limits.trackSegments) {
    return {
      ok: false,
      message: "このステージの線路上限では見本を配置できません。"
    };
  }

  for (const edge of sampleEdges) {
    if (!state.edges.includes(edge)) {
      state.edges.push(edge);
      state.addedEdges.push(edge);
    }
  }

  return {
    ok: true,
    message: "見本の待避線を配置しました。信号機も2基設置しました。"
  };
}