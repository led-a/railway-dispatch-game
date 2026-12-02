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

  return [...nodes]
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
  return state.baseEdges.includes(edge);
}

function isDiagonalEdge(a, b) {
  const first = parseNode(a);
  const second = parseNode(b);

  return (
    Math.abs(first.x - second.x) === 1 &&
    Math.abs(first.y - second.y) === 1
  );
}
export function getEdgeCost(edge) {
  const [a, b] = edge.split("|");
  return isDiagonalEdge(a, b) ? 2 : 1;
}
export function getTrackCost(edges) {
  return edges.reduce((total, edge) => total + getEdgeCost(edge), 0);
}
export function addPlatform(state, edge) {
  if (!state.edges.includes(edge)) {
    return { ok: false, message: "線路がある場所を選択してください。" };
  }
  const [a, b] = edge.split("|");
  const station = state.stations.find(item =>
    item.node === a || item.node === b
  );
  if (!station) {
    return { ok: false, message: "駅に接する線路を選択してください。" };
  }
  state.platforms = state.platforms.filter(
    platform => platform.stationId !== station.id
  );
  state.platforms.push({
    stationId: station.id,
    edge
  });
  return {
    ok: true,
    message: `${station.name}にホームを設置しました。`
  };
}
export function removePlatform(state, edge) {
  const previousLength = state.platforms.length;
  state.platforms = state.platforms.filter(
    platform => platform.edge !== edge
  );
  if (state.platforms.length === previousLength) {
    return { ok: false, message: "この線路にはホームがありません。" };
  }
  return { ok: true, message: "ホームを撤去しました。" };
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

export function addTrackPath(state, a, b, stage) {
  if (!a || !b || a === b) {
    return {
      ok: false,
      message: "異なる2地点を選択してください。"
    };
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
      point.x >= 11 ||
      point.y >= 7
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

  if (
    state.addedEdges.length + newEdges.length >
    stage.limits.trackSegments
  ) {
    return {
      ok: false,
      message: `追加線路の上限を超えます。残りは${stage.limits.trackSegments - state.addedEdges.length}区間です。`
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

  if (isDiagonal) {
    const baseNode = nodes.find(node => getDegree(state, node) === 2);
    const branchNode = nodes.find(node => node !== baseNode);

    if (
      !baseNode ||
      !existingNodes.has(baseNode) ||
      getDegree(state, branchNode) > 1
    ) {
      return {
        ok: false,
        message: "斜め線路は本線の途中と分岐側の線路端を接続してください。"
      };
    }

    const branchEdge = edgeKey(baseNode, branchNode);

    if (state.edges.includes(branchEdge)) {
      return {
        ok: false,
        message: "その分岐線は既に存在します。"
      };
    }
  }

  const simulatedState = {
    ...state,
    edges: [...state.edges, ...newEdges]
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
      const hasDiagonal = newEdges.some(edge => {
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

  const switchCount = getSwitchNodes(simulatedState).length;

  if (switchCount > stage.limits.turnouts) {
    return {
      ok: false,
      message: `分岐器は${stage.limits.turnouts}か所までです。`
    };
  }

  state.edges.push(...newEdges);
  state.addedEdges.push(...newEdges);

  syncSwitches(state);

  return {
    ok: true,
    message: `${newEdges.length}区間の線路を敷設しました。`
  };
}

export function addSignal(state, edge, stage) {
  if (!state.edges.includes(edge)) {
    return {
      ok: false,
      message: "線路がある場所に設置してください。"
    };
  }

  if (state.signals.some(signal => signal.edge === edge)) {
    return {
      ok: false,
      message: "その区間には既に信号機があります。"
    };
  }

  if (state.signals.length >= stage.limits.signals) {
    return {
      ok: false,
      message: "信号機の設置上限に達しています。"
    };
  }

  let index = 1;

  while (
    state.signals.some(signal => signal.id === `signal-${index}`)
  ) {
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
    return {
      ok: false,
      message: "既設線路は撤去できません。"
    };
  }

  state.addedEdges = state.addedEdges.filter(item => item !== edge);
  state.edges = state.edges.filter(item => item !== edge);
  state.signals = state.signals.filter(signal => signal.edge !== edge);

  syncSwitches(state);

  return {
    ok: true,
    message: "線路を撤去しました。"
  };
}

export function removeSignal(state, signalId) {
  const previousLength = state.signals.length;

  state.signals = state.signals.filter(
    signal => signal.id !== signalId
  );

  if (state.signals.length === previousLength) {
    return {
      ok: false,
      message: "信号機が見つかりません。"
    };
  }

  return {
    ok: true,
    message: "信号機を撤去しました。"
  };
}

function getSampleEdges() {
  const path = [
    "2,3",
    "3,2",
    "4,2",
    "5,2",
    "6,2",
    "7,2",
    "8,3"
  ];

  const edges = [];

  for (let i = 0; i < path.length - 1; i++) {
    edges.push(edgeKey(path[i], path[i + 1]));
  }

  edges.push(edgeKey("4,3", "5,3"));

  return edges;
}

export function applySampleLayout(state, stage) {
  const sampleEdges = getSampleEdges();
  const missingEdges = sampleEdges.filter(
    edge => !state.edges.includes(edge)
  );

  if (
    state.addedEdges.length + missingEdges.length >
    stage.limits.trackSegments
  ) {
    return {
      ok: false,
      message: "見本の配線が追加線路の上限を超えます。"
    };
  }

  const simulatedState = {
    ...state,
    edges: [...state.edges, ...missingEdges]
  };

  if (getSwitchNodes(simulatedState).length > stage.limits.turnouts) {
    return {
      ok: false,
      message: "見本を配置すると分岐器の上限を超えます。"
    };
  }

  for (const edge of simulatedState.edges) {
    const [a, b] = edge.split("|");

    if (
      getDegree(simulatedState, a) > 3 ||
      getDegree(simulatedState, b) > 3
    ) {
      return {
        ok: false,
        message: "見本の配線が線路の接続上限を超えます。"
      };
    }
  }

  state.edges.push(...missingEdges);
  state.addedEdges.push(...missingEdges);

  syncSwitches(state);

  return {
    ok: true,
    message: "見本の配線を配置しました。"
  };
}

export function validateLayout(state, stage) {
  const errors = [];

  if (state.addedEdges.length > stage.limits.trackSegments) {
    errors.push("追加線路の上限を超えています。");
  }

  if (getSwitchNodes(state).length > stage.limits.turnouts) {
    errors.push(`分岐器は${stage.limits.turnouts}か所までです。`);
  }

  if (state.signals.length > stage.limits.signals) {
    errors.push(`信号機は${stage.limits.signals}基までです。`);
  }

  for (const edge of stage.requiredEdges ?? []) {
    if (!state.edges.includes(edge)) {
      errors.push("指定された線路がまだ敷設されていません。");
      break;
    }
  }

  for (const train of stage.trains) {
    const startEdge = edgeKey(
      train.startEdge[0],
      train.startEdge[1]
    );

    if (!state.edges.includes(startEdge)) {
      errors.push(`${train.label}の出発線路がありません。`);
    }

    if (!hasRoute(state, train.startEdge[1], train.target)) {
      errors.push(`${train.label}の目的地まで線路がつながっていません。`);
    }
  }

  for (const station of stage.stations) {
    if (
      !station.platformEdges.some(edge => state.edges.includes(edge))
    ) {
      errors.push(`${station.name}のホームに接する線路がありません。`);
    }
  }

  return {
    ok: errors.length === 0,
    errors: [...new Set(errors)]
  };
}