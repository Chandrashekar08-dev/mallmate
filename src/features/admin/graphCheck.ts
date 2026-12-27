import type { Floor, NavEdge, NavNode, Place } from '@/features/malls/types';
import { findRoute } from '@/features/routing/router';

export interface GraphCheckReport {
  totalPlaces: number;
  unreachablePlaces: string[];
  unreachableAccessibleFloors: string[];
  ok: boolean;
}

export function checkNavigationGraph(
  floors: Floor[],
  places: Place[],
  nodes: NavNode[],
  edges: NavEdge[]
): GraphCheckReport {
  const entrance = places.find((p) => p.kind === 'entrance' && p.node_id) ?? places.find((p) => p.node_id);
  const startNodeId = entrance?.node_id ?? nodes[0]?.id;

  if (!startNodeId) {
    return {
      totalPlaces: places.length,
      unreachablePlaces: places.map((p) => p.name),
      unreachableAccessibleFloors: floors.map((f) => f.code),
      ok: false,
    };
  }

  const unreachablePlaces: string[] = [];
  for (const p of places) {
    if (!p.node_id) {
      unreachablePlaces.push(`${p.name} (no node)`);
      continue;
    }
    const res = findRoute(nodes, edges, floors, startNodeId, p.node_id, { accessible: false });
    if (res.status !== 'ok') {
      unreachablePlaces.push(p.name);
    }
  }

  const unreachableAccessibleFloors: string[] = [];
  for (const f of floors) {
    const floorNode = nodes.find((n) => n.floor_id === f.id);
    if (!floorNode) {
      unreachableAccessibleFloors.push(f.code);
      continue;
    }
    const res = findRoute(nodes, edges, floors, startNodeId, floorNode.id, { accessible: true });
    if (res.status !== 'ok') {
      unreachableAccessibleFloors.push(f.code);
    }
  }

  return {
    totalPlaces: places.length,
    unreachablePlaces,
    unreachableAccessibleFloors,
    ok: unreachablePlaces.length === 0 && unreachableAccessibleFloors.length === 0,
  };
}
