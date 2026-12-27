import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { config as loadEnv } from 'dotenv';

loadEnv({ path: '.env.local' });
loadEnv({ path: '.env' });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('Missing VITE_SUPABASE_URL/SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const METRES_PER_UNIT = 0.1;

function distM(x1: number, y1: number, x2: number, y2: number): number {
  return Math.round(Math.hypot(x2 - x1, y2 - y1) * METRES_PER_UNIT * 10) / 10;
}

type FloorCode = 'B2' | 'B1' | 'G' | 'L1' | 'L2';

interface PlaceDef {
  floor: FloorCode;
  kind: string;
  category?: string;
  name: string;
  description: string;
  unit?: string;
  tags: string[];
  x: number;
  y: number;
  isAccessible?: boolean;
  connectorGroup?: string;
}

async function main() {
  console.log('Seeding Orchid Central Mall (Demo)...');

  // 1. Categories
  const categories = [
    { slug: 'fashion', name: 'Fashion & Apparel', icon: 'shirt', keywords: ['clothes', 'apparel', 'dress', 'jacket', 'shirt', 'jeans'] },
    { slug: 'footwear', name: 'Footwear', icon: 'footprints', keywords: ['shoes', 'sneakers', 'boots', 'sandals', 'footwear', 'stride'] },
    { slug: 'electronics', name: 'Electronics', icon: 'smartphone', keywords: ['tech', 'phone', 'laptop', 'gadgets', 'audio', 'headphones'] },
    { slug: 'dining', name: 'Dining & Cafes', icon: 'utensils', keywords: ['food', 'coffee', 'cafe', 'restaurant', 'eat', 'lunch', 'dinner'] },
    { slug: 'beauty', name: 'Beauty & Wellness', icon: 'sparkles', keywords: ['cosmetics', 'skincare', 'perfume', 'salon', 'pharmacy'] },
    { slug: 'entertainment', name: 'Entertainment', icon: 'film', keywords: ['cinema', 'movies', 'arcade', 'games', 'theatre'] },
    { slug: 'books', name: 'Books & Gifts', icon: 'book-open', keywords: ['books', 'stationery', 'gifts', 'cards', 'toys'] },
    { slug: 'groceries', name: 'Supermarket', icon: 'shopping-basket', keywords: ['grocery', 'market', 'snacks', 'drinks'] },
  ];

  const { data: catRows, error: catErr } = await supabase
    .from('categories')
    .upsert(categories, { onConflict: 'slug' })
    .select('id, slug');
  if (catErr) throw catErr;
  const catMap = new Map(catRows.map((c) => [c.slug, c.id]));

  // 2. Remove existing demo mall to ensure clean idempotent seed
  const { data: existingMall } = await supabase
    .from('malls')
    .select('id')
    .eq('slug', 'orchid-central-demo')
    .maybeSingle();

  if (existingMall) {
    const { error: delErr } = await supabase.from('malls').delete().eq('id', existingMall.id);
    if (delErr) throw delErr;
  }

  // 3. Insert Demo Mall
  const { data: mall, error: mallErr } = await supabase
    .from('malls')
    .insert({
      slug: 'orchid-central-demo',
      name: 'Orchid Central Mall (Demo)',
      city: 'Bengaluru',
      address: '42 Residency Road, Central District',
      opening_hours: { mon_sun: '10:00 - 22:00' },
      is_demo: true,
      is_published: true,
    })
    .select('id')
    .single();
  if (mallErr) throw mallErr;
  const mallId = mall.id as string;

  // 4. Insert 5 Floors
  const floorDefs: { code: FloorCode; name: string; level_index: number; is_parking: boolean }[] = [
    { code: 'B2', name: 'Basement 2 (Parking)', level_index: -2, is_parking: true },
    { code: 'B1', name: 'Basement 1 (Parking)', level_index: -1, is_parking: true },
    { code: 'G', name: 'Ground Floor', level_index: 0, is_parking: false },
    { code: 'L1', name: 'Level 1', level_index: 1, is_parking: false },
    { code: 'L2', name: 'Level 2', level_index: 2, is_parking: false },
  ];

  const { data: floorRows, error: floorErr } = await supabase
    .from('floors')
    .insert(floorDefs.map((f) => ({ ...f, mall_id: mallId })))
    .select('id, code, level_index');
  if (floorErr) throw floorErr;
  const floorMap = new Map<FloorCode, string>();
  for (const f of floorRows) floorMap.set(f.code as FloorCode, f.id as string);

  // 5. Upload SVGs and insert floor_maps
  for (const f of floorDefs) {
    const svgPathLocal = path.resolve('supabase/seed/maps', `${f.code}.svg`);
    const svgContent = fs.readFileSync(svgPathLocal);
    const storagePath = `${mallId}/${f.code}.svg`;

    const { error: upErr } = await supabase.storage
      .from('floor-maps')
      .upload(storagePath, svgContent, { contentType: 'image/svg+xml', upsert: true });
    if (upErr) throw upErr;

    const { error: fmErr } = await supabase.from('floor_maps').insert({
      floor_id: floorMap.get(f.code)!,
      svg_path: storagePath,
      width: 1000,
      height: 700,
      metres_per_unit: METRES_PER_UNIT,
    });
    if (fmErr) throw fmErr;
  }

  // 6. Build Walkway Graph + Connector Nodes per floor
  interface NodeInsert {
    key: string;
    mall_id: string;
    floor_id: string;
    x: number;
    y: number;
    kind: string;
    label: string | null;
    connector_group: string | null;
  }
  const nodesToInsert: NodeInsert[] = [];
  const edgesToInsert: { fromKey: string; toKey: string; kind: string; distance_m: number; is_accessible: boolean; is_bidirectional: boolean }[] = [];

  const addNode = (
    key: string,
    floor: FloorCode,
    x: number,
    y: number,
    kind: string,
    label: string | null = null,
    connector_group: string | null = null
  ) => {
    nodesToInsert.push({
      key,
      mall_id: mallId,
      floor_id: floorMap.get(floor)!,
      x,
      y,
      kind,
      label,
      connector_group,
    });
  };

  const nodeCoords = new Map<string, { x: number; y: number }>();
  const regNode = (
    key: string,
    floor: FloorCode,
    x: number,
    y: number,
    kind: string,
    label: string | null = null,
    connector_group: string | null = null
  ) => {
    nodeCoords.set(key, { x, y });
    addNode(key, floor, x, y, kind, label, connector_group);
  };

  const connect = (
    a: string,
    b: string,
    kind = 'walk',
    is_accessible = true,
    is_bidirectional = true,
    customDist?: number
  ) => {
    const ca = nodeCoords.get(a)!;
    const cb = nodeCoords.get(b)!;
    const d = customDist ?? distM(ca.x, ca.y, cb.x, cb.y);
    edgesToInsert.push({ fromKey: a, toKey: b, kind, distance_m: d, is_accessible, is_bidirectional });
  };

  // Create corridor grid on all 5 floors
  const xs = [140, 260, 380, 500, 620, 740, 860];
  const ys = [220, 350, 480];

  for (const f of ['B2', 'B1', 'G', 'L1', 'L2'] as FloorCode[]) {
    for (const y of ys) {
      for (const x of xs) {
        regNode(`${f}:w:${x}:${y}`, f, x, y, 'walkway');
      }
      for (let i = 0; i < xs.length - 1; i++) {
        connect(`${f}:w:${xs[i]}:${y}`, `${f}:w:${xs[i + 1]}:${y}`);
      }
    }
    // Vertical corridor links at x = 140, 260, 500, 740, 860
    for (const x of [140, 260, 500, 740, 860]) {
      connect(`${f}:w:${x}:220`, `${f}:w:${x}:350`);
      connect(`${f}:w:${x}:350`, `${f}:w:${x}:480`);
    }

    // Lifts (all 5 floors)
    regNode(`${f}:lift-1`, f, 180, 350, 'elevator', 'Lift 1', 'lift-1');
    connect(`${f}:lift-1`, `${f}:w:140:350`);
    connect(`${f}:lift-1`, `${f}:w:260:350`);

    regNode(`${f}:lift-2`, f, 500, 350, 'elevator', 'Lift 2', 'lift-2');
    connect(`${f}:lift-2`, `${f}:w:500:350`);
    connect(`${f}:lift-2`, `${f}:w:380:350`);
    connect(`${f}:lift-2`, `${f}:w:620:350`);

    regNode(`${f}:lift-3`, f, 820, 350, 'elevator', 'Lift 3', 'lift-3');
    connect(`${f}:lift-3`, `${f}:w:740:350`);
    connect(`${f}:lift-3`, `${f}:w:860:350`);

    // Stairwells (all 5 floors)
    regNode(`${f}:stair-west`, f, 220, 350, 'stairs', 'Stairwell West', 'stair-west');
    connect(`${f}:stair-west`, `${f}:w:260:350`);
    connect(`${f}:stair-west`, `${f}:w:140:350`);

    regNode(`${f}:stair-east`, f, 780, 350, 'stairs', 'Stairwell East', 'stair-east');
    connect(`${f}:stair-east`, `${f}:w:740:350`);
    connect(`${f}:stair-east`, `${f}:w:860:350`);
  }

  // Vertical edges for Lifts & Stairs across B2 -> B1 -> G -> L1 -> L2
  const allFloors: FloorCode[] = ['B2', 'B1', 'G', 'L1', 'L2'];
  for (let i = 0; i < allFloors.length - 1; i++) {
    const f1 = allFloors[i];
    const f2 = allFloors[i + 1];
    connect(`${f1}:lift-1`, `${f2}:lift-1`, 'elevator', true, true, 4);
    connect(`${f1}:lift-2`, `${f2}:lift-2`, 'elevator', true, true, 4);
    connect(`${f1}:lift-3`, `${f2}:lift-3`, 'elevator', true, true, 4);
    connect(`${f1}:stair-west`, `${f2}:stair-west`, 'stairs', false, true, 5);
    connect(`${f1}:stair-east`, `${f2}:stair-east`, 'stairs', false, true, 5);
  }

  // Escalators (G <-> L1 <-> L2, one-way pairs)
  for (const f of ['G', 'L1', 'L2'] as FloorCode[]) {
    regNode(`${f}:esc-up`, f, 440, 290, 'escalator', 'Escalator Up', 'esc-up');
    connect(`${f}:esc-up`, `${f}:w:380:220`);
    connect(`${f}:esc-up`, `${f}:w:500:220`);

    regNode(`${f}:esc-down`, f, 560, 290, 'escalator', 'Escalator Down', 'esc-down');
    connect(`${f}:esc-down`, `${f}:w:500:220`);
    connect(`${f}:esc-down`, `${f}:w:620:220`);
  }
  connect('G:esc-up', 'L1:esc-up', 'escalator', false, false, 6);
  connect('L1:esc-up', 'L2:esc-up', 'escalator', false, false, 6);
  connect('L2:esc-down', 'L1:esc-down', 'escalator', false, false, 6);
  connect('L1:esc-down', 'G:esc-down', 'escalator', false, false, 6);

  // 7. Places (30+ stores/restaurants + facilities across all floors)
  const placesDef: PlaceDef[] = [
    // Ground Floor (G) Stores & Restaurants
    { floor: 'G', kind: 'store', category: 'fashion', name: 'Aurelia Threads', description: 'Contemporary womenswear and seasonal collections.', unit: 'G-01', tags: ['fashion', 'clothing', 'women'], x: 165, y: 125 },
    { floor: 'G', kind: 'store', category: 'beauty', name: 'Lumina Botanicals', description: 'Skincare, fragrances, and natural beauty.', unit: 'G-02', tags: ['skincare', 'perfume', 'beauty'], x: 375, y: 125 },
    { floor: 'G', kind: 'restaurant', category: 'dining', name: 'Roast & Crumb', description: 'Artisanal coffee, pastries, and light breakfast.', unit: 'G-03', tags: ['coffee', 'cafe', 'bakery'], x: 625, y: 125 },
    { floor: 'G', kind: 'store', category: 'groceries', name: 'Harvest Pantry', description: 'Gourmet market, fresh produce, and snacks.', unit: 'G-04', tags: ['grocery', 'supermarket', 'snacks'], x: 835, y: 125 },
    { floor: 'G', kind: 'store', category: 'fashion', name: 'Northwind Outfitters', description: 'Outdoor apparel, backpacks, and travel gear.', unit: 'G-05', tags: ['outdoor', 'jackets', 'bags'], x: 165, y: 575 },
    { floor: 'G', kind: 'store', category: 'books', name: 'Paperbark Books', description: 'Fiction, design books, and stationery.', unit: 'G-06', tags: ['books', 'gifts', 'stationery'], x: 375, y: 575 },
    { floor: 'G', kind: 'restaurant', category: 'dining', name: 'Matcha House', description: 'Specialty teas, matcha lattes, and desserts.', unit: 'G-07', tags: ['tea', 'cafe', 'desserts'], x: 625, y: 575 },
    { floor: 'G', kind: 'store', category: 'beauty', name: 'Velvet & Co. Pharmacy', description: 'Health essentials, vitamins, and personal care.', unit: 'G-08', tags: ['pharmacy', 'health', 'wellness'], x: 835, y: 575 },
    { floor: 'G', kind: 'store', category: 'electronics', name: 'Volt Mobile', description: 'Smartphones, cases, and quick repairs.', unit: 'G-09', tags: ['phones', 'accessories', 'tech'], x: 110, y: 270 },
    { floor: 'G', kind: 'store', category: 'fashion', name: 'Knit & Loom', description: 'Everyday basics and organic cotton essentials.', unit: 'G-10', tags: ['basics', 'cotton', 'apparel'], x: 890, y: 270 },

    // Ground Floor Facilities (Entrances, Exits, ATM, Info Desk, Washroom)
    { floor: 'G', kind: 'entrance', name: 'Main Entrance', description: 'Primary south plaza entrance with step-free access.', tags: ['entrance', 'south'], x: 500, y: 650 },
    { floor: 'G', kind: 'entrance', name: 'West Entrance', description: 'West drop-off entrance near Lift 1.', tags: ['entrance', 'west'], x: 45, y: 350 },
    { floor: 'G', kind: 'exit', name: 'North Exit', description: 'Exit toward Residency Road bus stop.', tags: ['exit', 'north'], x: 500, y: 45 },
    { floor: 'G', kind: 'exit', name: 'East Exit', description: 'Exit toward East Taxi Stand.', tags: ['exit', 'east'], x: 955, y: 350 },
    { floor: 'G', kind: 'exit', name: 'South Plaza Exit', description: 'Main south exit to parking ramp and plaza.', tags: ['exit', 'south'], x: 540, y: 650 },
    { floor: 'G', kind: 'info_desk', name: 'Concierge & Info Desk', description: 'Visitor assistance, lost & found, and wheelchairs.', tags: ['info', 'help', 'wheelchair'], x: 500, y: 430 },
    { floor: 'G', kind: 'atm', name: 'Central Bank ATM', description: '24-hour cash withdrawal and deposit.', tags: ['atm', 'cash', 'bank'], x: 260, y: 430 },
    { floor: 'G', kind: 'washroom', name: 'Ground Floor Washrooms', description: 'Accessible restrooms and baby changing room.', tags: ['washroom', 'toilet', 'accessible'], x: 740, y: 270, isAccessible: true },

    // Level 1 (L1) Stores & Facilities
    { floor: 'L1', kind: 'store', category: 'footwear', name: 'Stride Footwear', description: 'Running shoes, sneakers, and everyday footwear.', unit: 'L1-01', tags: ['shoes', 'sneakers', 'running', 'footwear'], x: 165, y: 125 },
    { floor: 'L1', kind: 'store', category: 'electronics', name: 'Circuit Lab', description: 'Laptops, headphones, cameras, and smart home.', unit: 'L1-02', tags: ['electronics', 'laptops', 'audio'], x: 375, y: 125 },
    { floor: 'L1', kind: 'store', category: 'fashion', name: 'Meridian Menswear', description: 'Tailored shirts, chinos, and formalwear.', unit: 'L1-03', tags: ['menswear', 'suits', 'shirts'], x: 625, y: 125 },
    { floor: 'L1', kind: 'store', category: 'footwear', name: 'SoleCraft Studio', description: 'Leather boots, loafers, and shoe care.', unit: 'L1-04', tags: ['shoes', 'boots', 'leather'], x: 835, y: 125 },
    { floor: 'L1', kind: 'store', category: 'fashion', name: 'Saffron & Silk', description: 'Festive wear, kurtas, and handloom textiles.', unit: 'L1-05', tags: ['ethnic', 'silk', 'fashion'], x: 165, y: 575 },
    { floor: 'L1', kind: 'store', category: 'electronics', name: 'SoundWave Audio', description: 'Hi-fi speakers, turntables, and noise-cancelling headphones.', unit: 'L1-06', tags: ['audio', 'speakers', 'headphones'], x: 375, y: 575 },
    { floor: 'L1', kind: 'restaurant', category: 'dining', name: 'Noodle Bar 88', description: 'Hand-pulled noodles, dumplings, and iced teas.', unit: 'L1-07', tags: ['noodles', 'asian', 'lunch'], x: 625, y: 575 },
    { floor: 'L1', kind: 'store', category: 'books', name: 'Wonderbox Toys', description: 'Board games, puzzles, and kids gifts.', unit: 'L1-08', tags: ['toys', 'games', 'kids'], x: 835, y: 575 },
    { floor: 'L1', kind: 'store', category: 'beauty', name: 'Atelier Optics', description: 'Eyewear, sunglasses, and eye exams.', unit: 'L1-09', tags: ['glasses', 'sunglasses', 'optics'], x: 110, y: 270 },
    { floor: 'L1', kind: 'store', category: 'fashion', name: 'Denim Republic', description: 'Selvedge denim, jackets, and casualwear.', unit: 'L1-10', tags: ['jeans', 'denim', 'casual'], x: 890, y: 270 },
    { floor: 'L1', kind: 'washroom', name: 'Level 1 Washrooms', description: 'Accessible restrooms near East corridor.', tags: ['washroom', 'toilet', 'accessible'], x: 740, y: 270, isAccessible: true },
    { floor: 'L1', kind: 'first_aid', name: 'First Aid Room', description: 'On-site medical assistance and AED.', tags: ['medical', 'first aid'], x: 260, y: 430, isAccessible: true },

    // Level 2 (L2) Food Court, Cinema, Stores & Facilities
    { floor: 'L2', kind: 'food_court', category: 'dining', name: 'Orchid Food Hall', description: '12 kitchens serving Indian, Asian, Mediterranean, and desserts.', unit: 'L2-FC', tags: ['food court', 'dining', 'lunch', 'dinner'], x: 280, y: 125 },
    { floor: 'L2', kind: 'cinema', category: 'entertainment', name: 'Starlight Multiplex', description: '6-screen laser projection cinema with recliner seating.', unit: 'L2-C1', tags: ['cinema', 'movies', 'film', 'tickets'], x: 720, y: 125 },
    { floor: 'L2', kind: 'restaurant', category: 'dining', name: 'Cedar & Spice', description: 'Wood-fired flatbreads and Mediterranean bowls.', unit: 'L2-03', tags: ['restaurant', 'dinner', 'mediterranean'], x: 165, y: 575 },
    { floor: 'L2', kind: 'store', category: 'entertainment', name: 'Pixel Arcade', description: 'VR experiences, claw machines, and family games.', unit: 'L2-04', tags: ['arcade', 'vr', 'games'], x: 375, y: 575 },
    { floor: 'L2', kind: 'restaurant', category: 'dining', name: 'Gelato Terrace', description: 'Small-batch Italian gelato and sorbets.', unit: 'L2-05', tags: ['ice cream', 'gelato', 'dessert'], x: 625, y: 575 },
    { floor: 'L2', kind: 'store', category: 'books', name: 'Canvas & Craft', description: 'Art supplies, home decor, and prints.', unit: 'L2-06', tags: ['art', 'decor', 'crafts'], x: 835, y: 575 },
    { floor: 'L2', kind: 'washroom', name: 'Level 2 Washrooms', description: 'Accessible restrooms near Food Hall.', tags: ['washroom', 'toilet', 'accessible'], x: 260, y: 270, isAccessible: true },

    // Parking Floor Washrooms
    { floor: 'B1', kind: 'washroom', name: 'B1 Washrooms', description: 'Accessible restrooms near Lift 2.', tags: ['washroom', 'toilet', 'accessible'], x: 500, y: 270, isAccessible: true },
    { floor: 'B2', kind: 'washroom', name: 'B2 Washrooms', description: 'Accessible restrooms near Lift 2.', tags: ['washroom', 'toilet', 'accessible'], x: 500, y: 270, isAccessible: true },

    // Connector Places (Lifts, Escalators, Stairs) so they appear on map & in search
    { floor: 'B2', kind: 'elevator', name: 'Lift 1 (West)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 180, y: 350, connectorGroup: 'lift-1' },
    { floor: 'B2', kind: 'elevator', name: 'Lift 2 (Central)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 500, y: 350, connectorGroup: 'lift-2' },
    { floor: 'B2', kind: 'elevator', name: 'Lift 3 (East)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 820, y: 350, connectorGroup: 'lift-3' },
    { floor: 'B1', kind: 'elevator', name: 'Lift 1 (West)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 180, y: 350, connectorGroup: 'lift-1' },
    { floor: 'B1', kind: 'elevator', name: 'Lift 2 (Central)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 500, y: 350, connectorGroup: 'lift-2' },
    { floor: 'B1', kind: 'elevator', name: 'Lift 3 (East)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 820, y: 350, connectorGroup: 'lift-3' },
    { floor: 'G', kind: 'elevator', name: 'Lift 1 (West)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 180, y: 350, connectorGroup: 'lift-1' },
    { floor: 'G', kind: 'elevator', name: 'Lift 2 (Central)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 500, y: 350, connectorGroup: 'lift-2' },
    { floor: 'G', kind: 'elevator', name: 'Lift 3 (East)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 820, y: 350, connectorGroup: 'lift-3' },
    { floor: 'L1', kind: 'elevator', name: 'Lift 1 (West)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 180, y: 350, connectorGroup: 'lift-1' },
    { floor: 'L1', kind: 'elevator', name: 'Lift 2 (Central)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 500, y: 350, connectorGroup: 'lift-2' },
    { floor: 'L1', kind: 'elevator', name: 'Lift 3 (East)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 820, y: 350, connectorGroup: 'lift-3' },
    { floor: 'L2', kind: 'elevator', name: 'Lift 1 (West)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 180, y: 350, connectorGroup: 'lift-1' },
    { floor: 'L2', kind: 'elevator', name: 'Lift 2 (Central)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 500, y: 350, connectorGroup: 'lift-2' },
    { floor: 'L2', kind: 'elevator', name: 'Lift 3 (East)', description: 'Serves B2, B1, G, L1, L2.', tags: ['lift', 'elevator'], x: 820, y: 350, connectorGroup: 'lift-3' },
  ];

  // Connect each non-connector place to its nearest walkway node on the same floor
  const placeNodeKeyMap = new Map<number, string>();
  placesDef.forEach((p, idx) => {
    if (p.connectorGroup) {
      placeNodeKeyMap.set(idx, `${p.floor}:${p.connectorGroup}`);
      return;
    }
    const key = `${p.floor}:place:${idx}`;
    regNode(key, p.floor, p.x, p.y, 'place', p.name);
    placeNodeKeyMap.set(idx, key);

    // Find nearest walkway node on this floor
    let bestKey = '';
    let bestDist = Infinity;
    for (const y of ys) {
      for (const x of xs) {
        const wKey = `${p.floor}:w:${x}:${y}`;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestDist) {
          bestDist = d;
          bestKey = wKey;
        }
      }
    }
    connect(key, bestKey);
  });

  // 8. Parking Zones (B2 A-D, B1 A-C)
  const zoneDefs: {
    floor: FloorCode;
    code: string;
    slot_from: number;
    slot_to: number;
    x: number;
    y: number;
    nearestWalk: string;
    liftName: string;
  }[] = [
    { floor: 'B2', code: 'A', slot_from: 1, slot_to: 49, x: 310, y: 135, nearestWalk: 'B2:w:260:220', liftName: 'Lift 1 (West)' },
    { floor: 'B2', code: 'B', slot_from: 50, slot_to: 99, x: 690, y: 135, nearestWalk: 'B2:w:740:220', liftName: 'Lift 3 (East)' },
    { floor: 'B2', code: 'C', slot_from: 100, slot_to: 149, x: 310, y: 565, nearestWalk: 'B2:w:260:480', liftName: 'Lift 2 (Central)' },
    { floor: 'B2', code: 'D', slot_from: 150, slot_to: 199, x: 690, y: 565, nearestWalk: 'B2:w:740:480', liftName: 'Lift 3 (East)' },
    { floor: 'B1', code: 'A', slot_from: 1, slot_to: 40, x: 310, y: 135, nearestWalk: 'B1:w:260:220', liftName: 'Lift 1 (West)' },
    { floor: 'B1', code: 'B', slot_from: 41, slot_to: 80, x: 690, y: 135, nearestWalk: 'B1:w:740:220', liftName: 'Lift 3 (East)' },
    { floor: 'B1', code: 'C', slot_from: 81, slot_to: 130, x: 500, y: 565, nearestWalk: 'B1:w:500:480', liftName: 'Lift 2 (Central)' },
  ];

  for (const z of zoneDefs) {
    const zKey = `${z.floor}:zone:${z.code}`;
    regNode(zKey, z.floor, z.x, z.y, 'parking_zone', `${z.floor} Zone ${z.code}`);
    connect(zKey, z.nearestWalk);
  }

  // Specific parking slot B2-C-124
  regNode('B2:slot:C:124', 'B2', 340, 540, 'parking_slot', 'B2 · Zone C · Slot 124');
  connect('B2:slot:C:124', 'B2:zone:C');
  connect('B2:slot:C:124', 'B2:w:380:480');

  // 6+ Locators across G, L1, L2
  const locatorDefs: { floor: FloorCode; label: string; x: number; y: number; walk: string; code: string }[] = [
    { floor: 'G', label: 'Ground Atrium Center', x: 500, y: 220, walk: 'G:w:500:220', code: 'LOCGATRUM2' },
    { floor: 'G', label: 'Ground West Corridor', x: 260, y: 350, walk: 'G:w:260:350', code: 'LOCGWEST33' },
    { floor: 'L1', label: 'Level 1 Footwear Wing', x: 260, y: 220, walk: 'L1:w:260:220', code: 'LOCLXSHOE4' },
    { floor: 'L1', label: 'Level 1 East Corridor', x: 740, y: 350, walk: 'L1:w:740:350', code: 'LOCLXEAST5' },
    { floor: 'L2', label: 'Level 2 Food Hall Entry', x: 260, y: 220, walk: 'L2:w:260:220', code: 'LOCL2FOOD6' },
    { floor: 'L2', label: 'Level 2 Cinema Lobby', x: 740, y: 220, walk: 'L2:w:740:220', code: 'LOCL2CINE7' },
  ];
  for (const l of locatorDefs) {
    regNode(`loc:${l.code}`, l.floor, l.x, l.y, 'locator', l.label);
    connect(`loc:${l.code}`, l.walk);
  }

  // Insert all nav_nodes in batches
  const { data: insertedNodes, error: nodeErr } = await supabase
    .from('nav_nodes')
    .insert(
      nodesToInsert.map(({ key: _k, ...rest }) => rest)
    )
    .select('id');
  if (nodeErr) throw nodeErr;

  const keyToNodeId = new Map<string, string>();
  nodesToInsert.forEach((n, idx) => {
    keyToNodeId.set(n.key, insertedNodes[idx].id as string);
  });

  // Insert all nav_edges
  const { error: edgeErr } = await supabase.from('nav_edges').insert(
    edgesToInsert.map((e) => ({
      mall_id: mallId,
      from_node: keyToNodeId.get(e.fromKey)!,
      to_node: keyToNodeId.get(e.toKey)!,
      kind: e.kind,
      distance_m: e.distance_m,
      is_accessible: e.is_accessible,
      is_bidirectional: e.is_bidirectional,
    }))
  );
  if (edgeErr) throw edgeErr;

  // Insert all places
  const { data: insertedPlaces, error: placeErr } = await supabase
    .from('places')
    .insert(
      placesDef.map((p, idx) => ({
        mall_id: mallId,
        floor_id: floorMap.get(p.floor)!,
        kind: p.kind,
        category_id: p.category ? catMap.get(p.category) ?? null : null,
        name: p.name,
        description: p.description,
        unit_number: p.unit ?? null,
        opening_hours: { daily: '10:00 - 22:00' },
        tags: p.tags,
        x: p.x,
        y: p.y,
        node_id: keyToNodeId.get(placeNodeKeyMap.get(idx)!)!,
        is_accessible: p.isAccessible ?? true,
        is_active: true,
      }))
    )
    .select('id, floor_id, name, kind');
  if (placeErr) throw placeErr;

  // Map (floor_id + name) -> place_id
  const placeLookup = new Map<string, string>();
  for (const p of insertedPlaces) {
    placeLookup.set(`${p.floor_id}:${p.name}`, p.id as string);
  }

  // Insert parking_zones
  const { data: insertedZones, error: zoneErr } = await supabase
    .from('parking_zones')
    .insert(
      zoneDefs.map((z) => ({
        mall_id: mallId,
        floor_id: floorMap.get(z.floor)!,
        code: z.code,
        vehicle_types: ['car', 'ev', 'motorcycle'],
        slot_from: z.slot_from,
        slot_to: z.slot_to,
        x: z.x,
        y: z.y,
        node_id: keyToNodeId.get(`${z.floor}:zone:${z.code}`)!,
        nearest_connector_place_id: placeLookup.get(`${floorMap.get(z.floor)!}:${z.liftName}`) ?? null,
      }))
    )
    .select('id, floor_id, code');
  if (zoneErr) throw zoneErr;

  const zoneLookup = new Map<string, string>();
  for (const z of insertedZones) {
    const fCode = floorDefs.find((f) => floorMap.get(f.code) === z.floor_id)!.code;
    zoneLookup.set(`${fCode}:${z.code}`, z.id as string);
  }

  // Insert parking_slot B2-C-124
  const { error: slotErr } = await supabase.from('parking_slots').insert({
    zone_id: zoneLookup.get('B2:C')!,
    label: '124',
    x: 340,
    y: 540,
    node_id: keyToNodeId.get('B2:slot:C:124')!,
  });
  if (slotErr) throw slotErr;

  // Insert QR locations (codes must match ^[A-Z2-9]{10}$)
  const qrRows: {
    mall_id: string;
    code: string;
    kind: string;
    label: string;
    floor_id: string;
    node_id: string;
    zone_id?: string | null;
    slot_label?: string | null;
    place_id?: string | null;
  }[] = [
    // Parking slot B2-C-124
    {
      mall_id: mallId,
      code: 'PRKB2C924X',
      kind: 'parking_slot',
      label: 'B2 · Zone C · Slot 124',
      floor_id: floorMap.get('B2')!,
      node_id: keyToNodeId.get('B2:slot:C:124')!,
      zone_id: zoneLookup.get('B2:C')!,
      slot_label: '124',
    },
    // One zone code per zone
    ...zoneDefs.map((z) => ({
      mall_id: mallId,
      code: `PRK${z.floor.replace('1', 'X')}${z.code}ZONE`.slice(0, 10).padEnd(10, '9'),
      kind: 'parking_zone',
      label: `${z.floor} · Zone ${z.code}`,
      floor_id: floorMap.get(z.floor)!,
      node_id: keyToNodeId.get(`${z.floor}:zone:${z.code}`)!,
      zone_id: zoneLookup.get(`${z.floor}:${z.code}`)!,
    })),
    // Exits & Entrances on G
    {
      mall_id: mallId,
      code: 'EXTGNORTH2',
      kind: 'exit',
      label: 'North Exit',
      floor_id: floorMap.get('G')!,
      node_id: keyToNodeId.get(placeNodeKeyMap.get(placesDef.findIndex((p) => p.name === 'North Exit'))!)!,
      place_id: placeLookup.get(`${floorMap.get('G')!}:North Exit`)!,
    },
    {
      mall_id: mallId,
      code: 'EXTGEAST33',
      kind: 'exit',
      label: 'East Exit',
      floor_id: floorMap.get('G')!,
      node_id: keyToNodeId.get(placeNodeKeyMap.get(placesDef.findIndex((p) => p.name === 'East Exit'))!)!,
      place_id: placeLookup.get(`${floorMap.get('G')!}:East Exit`)!,
    },
    {
      mall_id: mallId,
      code: 'EXTGSOUTH4',
      kind: 'exit',
      label: 'South Plaza Exit',
      floor_id: floorMap.get('G')!,
      node_id: keyToNodeId.get(placeNodeKeyMap.get(placesDef.findIndex((p) => p.name === 'South Plaza Exit'))!)!,
      place_id: placeLookup.get(`${floorMap.get('G')!}:South Plaza Exit`)!,
    },
    {
      mall_id: mallId,
      code: 'ENTGMAIN55',
      kind: 'entrance',
      label: 'Main Entrance',
      floor_id: floorMap.get('G')!,
      node_id: keyToNodeId.get(placeNodeKeyMap.get(placesDef.findIndex((p) => p.name === 'Main Entrance'))!)!,
      place_id: placeLookup.get(`${floorMap.get('G')!}:Main Entrance`)!,
    },
    {
      mall_id: mallId,
      code: 'ENTGWEST66',
      kind: 'entrance',
      label: 'West Entrance',
      floor_id: floorMap.get('G')!,
      node_id: keyToNodeId.get(placeNodeKeyMap.get(placesDef.findIndex((p) => p.name === 'West Entrance'))!)!,
      place_id: placeLookup.get(`${floorMap.get('G')!}:West Entrance`)!,
    },
    // Locators
    ...locatorDefs.map((l) => ({
      mall_id: mallId,
      code: l.code,
      kind: 'locator',
      label: l.label,
      floor_id: floorMap.get(l.floor)!,
      node_id: keyToNodeId.get(`loc:${l.code}`)!,
    })),
  ];

  const { error: qrErr } = await supabase.from('qr_locations').insert(qrRows);
  if (qrErr) throw qrErr;

  console.log(
    `Seeded Orchid Central Mall (Demo): ${floorRows.length} floors, ${insertedPlaces.length} places, ${insertedNodes.length} nav_nodes, ${edgesToInsert.length} nav_edges, ${insertedZones.length} parking_zones, ${qrRows.length} qr_locations.`
  );
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
