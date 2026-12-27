import { describe, expect, it } from 'vitest';
import {
  findRoute,
  nearest,
  type RouteEdge,
  type RouteFloor,
  type RouteNode,
} from '@/features/routing/router';

const FLOORS: RouteFloor[] = [
  { id: 'f-b2', code: 'B2', name: 'Basement 2', level_index: -2 },
  { id: 'f-b1', code: 'B1', name: 'Basement 1', level_index: -1 },
  { id: 'f-g', code: 'G', name: 'Ground', level_index: 0 },
  { id: 'f-l1', code: 'L1', name: 'Level 1', level_index: 1 },
  { id: 'f-l2', code: 'L2', name: 'Level 2', level_index: 2 },
];

function buildDemoLikeGraph(): { nodes: RouteNode[]; edges: RouteEdge[] } {
  const nodes: RouteNode[] = [];
  const edges: RouteEdge[] = [];
  let edgeId = 1;
  const xs = [140, 260, 380, 500, 620, 740, 860];
  const ys = [220, 350, 480];

  const addEdge = (
    from: string,
    to: string,
    kind: RouteEdge['kind'],
    dist: number,
    is_accessible = true,
    is_bidirectional = true
  ) => {
    edges.push({
      id: `e-${edgeId++}`,
      from_node: from,
      to_node: to,
      kind,
      distance_m: dist,
      is_accessible,
      is_bidirectional,
    });
  };

  for (const f of FLOORS) {
    for (const y of ys) {
      for (const x of xs) {
        nodes.push({
          id: `${f.code}:w:${x}:${y}`,
          floor_id: f.id,
          x,
          y,
          kind: 'walkway',
          label: null,
          connector_group: null,
        });
      }
      for (let i = 0; i < xs.length - 1; i++) {
        addEdge(`${f.code}:w:${xs[i]}:${y}`, `${f.code}:w:${xs[i + 1]}:${y}`, 'walk', 12);
      }
    }
    for (const x of [140, 260, 500, 740, 860]) {
      addEdge(`${f.code}:w:${x}:220`, `${f.code}:w:${x}:350`, 'walk', 13);
      addEdge(`${f.code}:w:${x}:350`, `${f.code}:w:${x}:480`, 'walk', 13);
    }

    nodes.push({
      id: `${f.code}:lift-2`,
      floor_id: f.id,
      x: 500,
      y: 350,
      kind: 'elevator',
      label: 'Lift 2',
      connector_group: 'lift-2',
    });
    addEdge(`${f.code}:lift-2`, `${f.code}:w:500:350`, 'walk', 1);

    nodes.push({
      id: `${f.code}:stair-west`,
      floor_id: f.id,
      x: 220,
      y: 350,
      kind: 'stairs',
      label: 'Stairwell West',
      connector_group: 'stair-west',
    });
    addEdge(`${f.code}:stair-west`, `${f.code}:w:260:350`, 'walk', 4);
  }

  for (let i = 0; i < FLOORS.length - 1; i++) {
    addEdge(`${FLOORS[i].code}:lift-2`, `${FLOORS[i + 1].code}:lift-2`, 'elevator', 4, true, true);
    addEdge(`${FLOORS[i].code}:stair-west`, `${FLOORS[i + 1].code}:stair-west`, 'stairs', 5, false, true);
  }

  for (const code of ['G', 'L1', 'L2']) {
    const f = FLOORS.find((fl) => fl.code === code)!;
    nodes.push({
      id: `${code}:esc-up`,
      floor_id: f.id,
      x: 440,
      y: 290,
      kind: 'escalator',
      label: 'Escalator Up',
      connector_group: 'esc-up',
    });
    addEdge(`${code}:esc-up`, `${code}:w:380:220`, 'walk', 9);
  }
  addEdge('G:esc-up', 'L1:esc-up', 'escalator', 6, false, false);
  addEdge('L1:esc-up', 'L2:esc-up', 'escalator', 6, false, false);

  return { nodes, edges };
}

describe('Phase 4: Routing Engine', () => {
  it('finds shortest path on a hand-made graph', () => {
    const nodes: RouteNode[] = [
      { id: 'A', floor_id: 'f-g', x: 0, y: 0, kind: 'walkway', label: 'A', connector_group: null },
      { id: 'B', floor_id: 'f-g', x: 100, y: 0, kind: 'walkway', label: 'B', connector_group: null },
      { id: 'C', floor_id: 'f-g', x: 100, y: 100, kind: 'walkway', label: 'C', connector_group: null },
    ];
    const edges: RouteEdge[] = [
      { id: 'e1', from_node: 'A', to_node: 'B', kind: 'walk', distance_m: 10, is_accessible: true, is_bidirectional: true },
      { id: 'e2', from_node: 'B', to_node: 'C', kind: 'walk', distance_m: 10, is_accessible: true, is_bidirectional: true },
      { id: 'e3', from_node: 'A', to_node: 'C', kind: 'walk', distance_m: 35, is_accessible: true, is_bidirectional: true },
    ];

    const res = findRoute(nodes, edges, FLOORS, 'A', 'C');
    expect(res.status).toBe('ok');
    expect(res.nodeIds).toEqual(['A', 'B', 'C']);
    expect(res.totalDistanceM).toBe(20);
  });

  it('A* cost equals Dijkstra on 200 random pairs in the demo mall graph', () => {
    const { nodes, edges } = buildDemoLikeGraph();
    let seed = 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 200; i++) {
      const a = nodes[Math.floor(nextRand() * nodes.length)].id;
      const b = nodes[Math.floor(nextRand() * nodes.length)].id;
      const accessible = i % 2 === 0;
      const aStar = findRoute(nodes, edges, FLOORS, a, b, { accessible, useDijkstra: false });
      const dijkstra = findRoute(nodes, edges, FLOORS, a, b, { accessible, useDijkstra: true });
      expect(aStar.status).toBe(dijkstra.status);
      expect(aStar.totalCost).toBe(dijkstra.totalCost);
    }
  });

  it('merges multi-floor lift hops into one step and names landmarks', () => {
    const { nodes, edges } = buildDemoLikeGraph();
    const res = findRoute(nodes, edges, FLOORS, 'B2:w:380:350', 'L2:w:620:350', { accessible: true });
    expect(res.status).toBe('ok');
    const liftSteps = res.steps.filter((s) => s.kind === 'elevator');
    expect(liftSteps).toHaveLength(1);
    expect(liftSteps[0].instruction).toBe('Take Lift 2 up to L2');
  });

  it('accessible mode never uses stairs or escalators', () => {
    const { nodes, edges } = buildDemoLikeGraph();
    const res = findRoute(nodes, edges, FLOORS, 'G:w:260:350', 'L1:w:260:350', { accessible: true });
    expect(res.status).toBe('ok');
    expect(res.steps.every((s) => s.kind !== 'stairs' && s.kind !== 'escalator')).toBe(true);
  });

  it('returns no_accessible_route when only stairs exist', () => {
    const nodes: RouteNode[] = [
      { id: 'G1', floor_id: 'f-g', x: 0, y: 0, kind: 'stairs', label: 'Stairs', connector_group: 's1' },
      { id: 'L1', floor_id: 'f-l1', x: 0, y: 0, kind: 'stairs', label: 'Stairs', connector_group: 's1' },
    ];
    const edges: RouteEdge[] = [
      { id: 'e1', from_node: 'G1', to_node: 'L1', kind: 'stairs', distance_m: 5, is_accessible: false, is_bidirectional: true },
    ];
    const res = findRoute(nodes, edges, FLOORS, 'G1', 'L1', { accessible: true });
    expect(res.status).toBe('no_accessible_route');
    expect(res.nodeIds).toEqual([]);
  });

  it('respects one-way escalators', () => {
    const nodes: RouteNode[] = [
      { id: 'G', floor_id: 'f-g', x: 0, y: 0, kind: 'escalator', label: 'Up Esc', connector_group: 'esc' },
      { id: 'L1', floor_id: 'f-l1', x: 0, y: 0, kind: 'escalator', label: 'Up Esc', connector_group: 'esc' },
    ];
    const edges: RouteEdge[] = [
      { id: 'e1', from_node: 'G', to_node: 'L1', kind: 'escalator', distance_m: 6, is_accessible: false, is_bidirectional: false },
    ];
    expect(findRoute(nodes, edges, FLOORS, 'G', 'L1').status).toBe('ok');
    expect(findRoute(nodes, edges, FLOORS, 'L1', 'G').status).toBe('no_route');
  });

  it('handles same start and end node', () => {
    const { nodes, edges } = buildDemoLikeGraph();
    const res = findRoute(nodes, edges, FLOORS, 'G:w:500:350', 'G:w:500:350');
    expect(res.status).toBe('ok');
    expect(res.nodeIds).toEqual(['G:w:500:350']);
    expect(res.totalDistanceM).toBe(0);
    expect(res.durationSec).toBe(0);
  });

  it('nearest() finds the closest candidate node in one Dijkstra pass', () => {
    const { nodes, edges } = buildDemoLikeGraph();
    const result = nearest(nodes, edges, FLOORS, 'G:w:140:350', ['G:w:260:350', 'G:w:860:350']);
    expect(result?.targetNodeId).toBe('G:w:260:350');
  });
});
