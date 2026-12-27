export interface Mall {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  opening_hours: Record<string, string>;
  image_url: string | null;
  is_demo: boolean;
  is_published: boolean;
}

export interface Floor {
  id: string;
  mall_id: string;
  code: string;
  name: string;
  level_index: number;
  is_parking: boolean;
}

export interface FloorMap {
  id: string;
  floor_id: string;
  svg_path: string;
  width: number;
  height: number;
  metres_per_unit: number;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  icon: string;
  keywords: string[];
}

export interface Place {
  id: string;
  mall_id: string;
  floor_id: string;
  kind: string;
  category_id: string | null;
  name: string;
  description: string | null;
  unit_number: string | null;
  opening_hours: Record<string, string> | null;
  tags: string[];
  x: number;
  y: number;
  node_id: string | null;
  is_accessible: boolean;
  is_active: boolean;
}

export interface NavNode {
  id: string;
  mall_id: string;
  floor_id: string;
  x: number;
  y: number;
  kind: string;
  label: string | null;
  connector_group: string | null;
}

export interface NavEdge {
  id: string;
  mall_id: string;
  from_node: string;
  to_node: string;
  kind: 'walk' | 'elevator' | 'escalator' | 'stairs' | 'ramp';
  distance_m: number;
  is_accessible: boolean;
  is_bidirectional: boolean;
}

export interface ParkingZone {
  id: string;
  mall_id: string;
  floor_id: string;
  code: string;
  vehicle_types: string[];
  slot_from: number;
  slot_to: number;
  x: number;
  y: number;
  node_id: string | null;
  nearest_connector_place_id: string | null;
}

export interface QrLocation {
  id: string;
  mall_id: string;
  code: string;
  kind: 'parking_slot' | 'parking_zone' | 'exit' | 'entrance' | 'locator';
  label: string;
  floor_id: string;
  node_id: string | null;
  zone_id: string | null;
  slot_label: string | null;
  place_id: string | null;
  is_active: boolean;
}

export interface MallBundle {
  mall: Mall;
  floors: Floor[];
  floorMaps: FloorMap[];
  categories: Category[];
  places: Place[];
  navNodes: NavNode[];
  navEdges: NavEdge[];
  parkingZones: ParkingZone[];
  qrLocations: QrLocation[];
  cachedAt: string;
}
