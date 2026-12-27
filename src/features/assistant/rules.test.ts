import { describe, expect, it } from 'vitest';
import { runRuleEngine } from '@/features/assistant/rules';
import type { Category, Place } from '@/features/malls/types';

const CATEGORIES: Category[] = [
  { id: 'c-foot', slug: 'footwear', name: 'Footwear', icon: 'footprints', keywords: ['shoes', 'sneakers'] },
  { id: 'c-din', slug: 'dining', name: 'Dining & Cafes', icon: 'utensils', keywords: ['food', 'coffee'] },
];

const PLACES: Place[] = [
  {
    id: 'p1', mall_id: 'm1', floor_id: 'f-l1', kind: 'store', category_id: 'c-foot',
    name: 'Stride Footwear', description: null, unit_number: 'L1-01', opening_hours: null,
    tags: ['shoes'], x: 165, y: 125, node_id: 'n1', is_accessible: true, is_active: true,
  },
  {
    id: 'p2', mall_id: 'm1', floor_id: 'f-l2', kind: 'food_court', category_id: 'c-din',
    name: 'Orchid Food Hall', description: null, unit_number: 'L2-FC', opening_hours: null,
    tags: ['food court'], x: 280, y: 125, node_id: 'n2', is_accessible: true, is_active: true,
  },
  {
    id: 'p3', mall_id: 'm1', floor_id: 'f-l2', kind: 'cinema', category_id: null,
    name: 'Starlight Multiplex', description: null, unit_number: 'L2-C1', opening_hours: null,
    tags: ['cinema'], x: 720, y: 125, node_id: 'n3', is_accessible: true, is_active: true,
  },
];

describe('Phase 7: Assistant Rule Engine', () => {
  it('handles all 6 core mall questions accurately', () => {
    const r1 = runRuleEngine('Find the nearest food court', PLACES, CATEGORIES, { hasParking: false, hasPosition: true });
    expect(r1.intent).toBe('nearest_facility');
    expect(r1.facility_kind).toBe('food_court');

    const r2 = runRuleEngine('Where can I buy shoes?', PLACES, CATEGORIES, { hasParking: false, hasPosition: false });
    expect(r2.intent).toBe('find_category');
    expect(r2.category_slug).toBe('footwear');

    const r3 = runRuleEngine('Find a washroom near me', PLACES, CATEGORIES, { hasParking: false, hasPosition: false });
    expect(r3.intent).toBe('nearest_facility');
    expect(r3.facility_kind).toBe('washroom');
    expect(r3.needs_position).toBe(true);

    const r4 = runRuleEngine('How do I reach PVR?', PLACES, CATEGORIES, { hasParking: false, hasPosition: false });
    expect(r4.place_name).toBe('PVR');
    expect(r4.facility_kind).toBe('cinema');

    const r5 = runRuleEngine('Where is my parked car?', PLACES, CATEGORIES, { hasParking: true, hasPosition: false });
    expect(r5.intent).toBe('find_car');

    const r6 = runRuleEngine('Find the nearest elevator', PLACES, CATEGORIES, { hasParking: false, hasPosition: true });
    expect(r6.intent).toBe('nearest_facility');
    expect(r6.facility_kind).toBe('elevator');
  });
});
