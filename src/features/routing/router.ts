import { MinHeap } from './minHeap';

export interface RouteNode {
  id: string;
  floor_id: string;
  x: number;
  y: number;
  kind: string;
  label: string | null;
  connector_group: string | null;
}

export interface RouteEdge {
  id: string;
  from_node: string;
  to_node: string;
  kind: 'walk' | 'elevator' | 'escalator' | 'stairs' | 'ramp';
  distance_m: number;
  is_accessible: boolean;
  is_bidirectional: boolean;
}

export interface RouteFloor {
  id: string;
  code: string;
  name: string;
  level_index: number;
}

export interface RouteStep {
  kind: 'walk' | 'elevator' | 'escalator' | 'stairs' | 'ramp';
  floorId: string;
  floorCode: string;
  targetFloorId?: string;
  targetFloorCode?: string;
  nodeIds: string[];
  distanceM: number;
  durationSec: number;
  instruction: string;
}

export interface RouteResult {
  status: 'ok' | 'no_route' | 'no_accessible_route';
  nodeIds: string[];
  totalDistanceM: number;
  totalCost: number;
  durationSec: number;
  steps: RouteStep[];
}

export interface RoutingGraph {
  nodesById: Map<string, RouteNode>;
  floorsById: Map<string, RouteFloor>;
  adj: Map<string, { to: string; edge: RouteEdge; cost: number }[]>;
  metresPerUnit: number;
}

export interface RouteOptions {
  accessible?: boolean;
  useDijkstra?: boolean;
}

export function computeEdgeCost(
  edge: RouteEdge,
  fromNode: RouteNode,
  toNode: RouteNode,
  floorsById: Map<string, RouteFloor>
): number {
  const f1 = floorsById.get(fromNode.floor_id)?.level_index ?? 0;
  const f2 = floorsById.get(toNode.floor_id)?.level_index ?? 0;
  const levelDiff = Math.max(1, Math.abs(f2 - f1));

  switch (edge.kind) {
    case 'walk':
    case 'ramp':
      return edge.distance_m;
    case 'elevator':
      return 25 * levelDiff + 20;
    case 'escalator':
      return 15 * levelDiff;
    case 'stairs':
      return 20 * levelDiff;
  }
}

export function buildGraph(
  nodes: RouteNode[],
  edges: RouteEdge[],
  floors: RouteFloor[],
  accessibleOnly: boolean,
  metresPerUnit = 0.1
): RoutingGraph {
  const nodesById = new Map(nodes.map((n) => [n.id, n]));
  const floorsById = new Map(floors.map((f) => [f.id, f]));
  const adj = new Map<string, { to: string; edge: RouteEdge; cost: number }[]>();

  for (const n of nodes) {
    adj.set(n.id, []);
  }

  for (const edge of edges) {
    if (accessibleOnly) {
      if (edge.kind === 'stairs' || edge.kind === 'escalator' || !edge.is_accessible) {
        continue;
      }
    }
    const fromNode = nodesById.get(edge.from_node);
    const toNode = nodesById.get(edge.to_node);
    if (!fromNode || !toNode) continue;

    const cost = computeEdgeCost(edge, fromNode, toNode, floorsById);
    adj.get(edge.from_node)!.push({ to: edge.to_node, edge, cost });
    if (edge.is_bidirectional) {
      const reverseCost = computeEdgeCost(edge, toNode, fromNode, floorsById);
      adj.get(edge.to_node)!.push({ to: edge.from_node, edge, cost: reverseCost });
    }
  }

  return { nodesById, floorsById, adj, metresPerUnit };
}

function heuristic(
  a: RouteNode,
  b: RouteNode,
  floorsById: Map<string, RouteFloor>,
  metresPerUnit: number
): number {
  if (a.floor_id === b.floor_id) {
    return Math.hypot(b.x - a.x, b.y - a.y) * metresPerUnit;
  }
  const la = floorsById.get(a.floor_id)?.level_index ?? 0;
  const lb = floorsById.get(b.floor_id)?.level_index ?? 0;
  return 15 * Math.abs(lb - la);
}

function connectorDurationSec(kind: RouteEdge['kind'], levelDiff: number): number {
  const floors = Math.max(1, levelDiff);
  switch (kind) {
    case 'elevator':
      return 20 + 6 * floors;
    case 'escalator':
      return 12 * floors;
    case 'stairs':
      return 15 * floors;
    default:
      return 0;
  }
}

function buildSteps(
  nodeIds: string[],
  edgeList: RouteEdge[],
  graph: RoutingGraph,
  accessible: boolean
): { steps: RouteStep[]; totalDistanceM: number; durationSec: number } {
  if (nodeIds.length <= 1) {
    const n = graph.nodesById.get(nodeIds[0]);
    const f = n ? graph.floorsById.get(n.floor_id) : undefined;
    return {
      steps: n && f
        ? [
            {
              kind: 'walk',
              floorId: f.id,
              floorCode: f.code,
              nodeIds: [n.id],
              distanceM: 0,
              durationSec: 0,
              instruction: `You are already at ${n.label || 'your destination'}`,
            },
          ]
        : [],
      totalDistanceM: 0,
      durationSec: 0,
    };
  }

  const walkSpeed = accessible ? 0.9 : 1.2;
  const steps: RouteStep[] = [];
  let totalDistanceM = 0;
  let totalDurationSec = 0;

  let i = 0;
  while (i < edgeList.length) {
    const firstEdge = edgeList[i];
    const isWalk = firstEdge.kind === 'walk' || firstEdge.kind === 'ramp';

    if (isWalk) {
      const startNode = graph.nodesById.get(nodeIds[i])!;
      const floor = graph.floorsById.get(startNode.floor_id)!;
      const segNodeIds = [nodeIds[i]];
      let segDist = 0;

      while (i < edgeList.length && (edgeList[i].kind === 'walk' || edgeList[i].kind === 'ramp')) {
        segDist += edgeList[i].distance_m;
        segNodeIds.push(nodeIds[i + 1]);
        i++;
      }

      segDist = Math.round(segDist * 10) / 10;
      const segDur = Math.round(segDist / walkSpeed);
      totalDistanceM += segDist;
      totalDurationSec += segDur;

      const endNode = graph.nodesById.get(segNodeIds[segNodeIds.length - 1])!;
      const destLabel = endNode.label || 'next junction';
      steps.push({
        kind: firstEdge.kind,
        floorId: floor.id,
        floorCode: floor.code,
        nodeIds: segNodeIds,
        distanceM: segDist,
        durationSec: segDur,
        instruction: `Walk ${Math.round(segDist)} m to ${destLabel}`,
      });
    } else {
      // Merge consecutive vertical connector edges of the same kind (e.g., multi-floor lift hops)
      const kind = firstEdge.kind;
      const entryNode = graph.nodesById.get(nodeIds[i])!;
      const entryFloor = graph.floorsById.get(entryNode.floor_id)!;
      const segNodeIds = [nodeIds[i]];
      let segDist = 0;

      while (
        i < edgeList.length &&
        edgeList[i].kind === kind &&
        (graph.nodesById.get(nodeIds[i])?.connector_group ?? null) === (entryNode.connector_group ?? null)
      ) {
        segDist += edgeList[i].distance_m;
        segNodeIds.push(nodeIds[i + 1]);
        i++;
      }

      const exitNode = graph.nodesById.get(segNodeIds[segNodeIds.length - 1])!;
      const exitFloor = graph.floorsById.get(exitNode.floor_id)!;
      const levelDiff = exitFloor.level_index - entryFloor.level_index;
      const direction = levelDiff >= 0 ? 'up' : 'down';
      const segDur = connectorDurationSec(kind, Math.abs(levelDiff));
      totalDistanceM += segDist;
      totalDurationSec += segDur;

      const connectorName =
        entryNode.label ||
        (kind === 'elevator' ? 'Lift' : kind === 'escalator' ? 'Escalator' : 'Stairs');

      steps.push({
        kind,
        floorId: entryFloor.id,
        floorCode: entryFloor.code,
        targetFloorId: exitFloor.id,
        targetFloorCode: exitFloor.code,
        nodeIds: segNodeIds,
        distanceM: Math.round(segDist * 10) / 10,
        durationSec: segDur,
        instruction: `Take ${connectorName} ${direction} to ${exitFloor.code}`,
      });
    }
  }

  return {
    steps,
    totalDistanceM: Math.round(totalDistanceM * 10) / 10,
    durationSec: totalDurationSec,
  };
}

export function findRoute(
  nodes: RouteNode[],
  edges: RouteEdge[],
  floors: RouteFloor[],
  fromNodeId: string,
  toNodeId: string,
  opts: RouteOptions = {}
): RouteResult {
  const accessible = Boolean(opts.accessible);
  const graph = buildGraph(nodes, edges, floors, accessible);

  if (!graph.nodesById.has(fromNodeId) || !graph.nodesById.has(toNodeId)) {
    return { status: 'no_route', nodeIds: [], totalDistanceM: 0, totalCost: 0, durationSec: 0, steps: [] };
  }

  if (fromNodeId === toNodeId) {
    const { steps } = buildSteps([fromNodeId], [], graph, accessible);
    return { status: 'ok', nodeIds: [fromNodeId], totalDistanceM: 0, totalCost: 0, durationSec: 0, steps };
  }

  const goal = graph.nodesById.get(toNodeId)!;
  const dist = new Map<string, number>([[fromNodeId, 0]]);
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, RouteEdge>();
  const closed = new Set<string>();
  const heap = new MinHeap<string>();

  const h0 = opts.useDijkstra
    ? 0
    : heuristic(graph.nodesById.get(fromNodeId)!, goal, graph.floorsById, graph.metresPerUnit);
  heap.push(h0, fromNodeId);

  while (heap.size > 0) {
    const popped = heap.pop()!;
    const current = popped.value;
    if (closed.has(current)) continue;
    if (current === toNodeId) break;
    closed.add(current);

    const gCurr = dist.get(current)!;
    for (const neighbor of graph.adj.get(current) ?? []) {
      if (closed.has(neighbor.to)) continue;
      const alt = gCurr + neighbor.cost;
      if (alt < (dist.get(neighbor.to) ?? Infinity)) {
        dist.set(neighbor.to, alt);
        prevNode.set(neighbor.to, current);
        prevEdge.set(neighbor.to, neighbor.edge);
        const h = opts.useDijkstra
          ? 0
          : heuristic(graph.nodesById.get(neighbor.to)!, goal, graph.floorsById, graph.metresPerUnit);
        heap.push(alt + h, neighbor.to);
      }
    }
  }

  if (!dist.has(toNodeId)) {
    return {
      status: accessible ? 'no_accessible_route' : 'no_route',
      nodeIds: [],
      totalDistanceM: 0,
      totalCost: 0,
      durationSec: 0,
      steps: [],
    };
  }

  const nodeIds: string[] = [];
  const edgeList: RouteEdge[] = [];
  let curr: string | undefined = toNodeId;
  while (curr) {
    nodeIds.push(curr);
    const pe = prevEdge.get(curr);
    if (pe) edgeList.push(pe);
    curr = prevNode.get(curr);
  }
  nodeIds.reverse();
  edgeList.reverse();

  const { steps, totalDistanceM, durationSec } = buildSteps(nodeIds, edgeList, graph, accessible);
  return {
    status: 'ok',
    nodeIds,
    totalDistanceM,
    totalCost: Math.round((dist.get(toNodeId) ?? 0) * 100) / 100,
    durationSec,
    steps,
  };
}

export function nearest(
  nodes: RouteNode[],
  edges: RouteEdge[],
  floors: RouteFloor[],
  fromNodeId: string,
  candidateNodeIds: string[],
  opts: RouteOptions = {}
): { targetNodeId: string; route: RouteResult } | null {
  if (candidateNodeIds.length === 0) return null;
  const accessible = Boolean(opts.accessible);
  const graph = buildGraph(nodes, edges, floors, accessible);
  const candidates = new Set(candidateNodeIds);

  if (!graph.nodesById.has(fromNodeId)) return null;

  const dist = new Map<string, number>([[fromNodeId, 0]]);
  const closed = new Set<string>();
  const heap = new MinHeap<string>();
  heap.push(0, fromNodeId);

  let foundTarget: string | null = null;
  while (heap.size > 0) {
    const { value: current } = heap.pop()!;
    if (closed.has(current)) continue;
    closed.add(current);

    if (candidates.has(current)) {
      foundTarget = current;
      break;
    }

    const gCurr = dist.get(current)!;
    for (const neighbor of graph.adj.get(current) ?? []) {
      if (closed.has(neighbor.to)) continue;
      const alt = gCurr + neighbor.cost;
      if (alt < (dist.get(neighbor.to) ?? Infinity)) {
        dist.set(neighbor.to, alt);
        heap.push(alt, neighbor.to);
      }
    }
  }

  if (!foundTarget) return null;
  const route = findRoute(nodes, edges, floors, fromNodeId, foundTarget, opts);
  return { targetNodeId: foundTarget, route };
}
