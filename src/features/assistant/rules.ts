import type { Category, Place } from '@/features/malls/types';

export type AssistantIntentType =
  | 'find_place'
  | 'find_category'
  | 'nearest_facility'
  | 'route_to'
  | 'find_car'
  | 'unknown';

export interface AssistantParsedQuery {
  intent: AssistantIntentType;
  place_name: string | null;
  category_slug: string | null;
  facility_kind: string | null;
  needs_position: boolean;
  reply: string;
}

const FACILITY_SYNONYMS: { kind: string; words: string[] }[] = [
  { kind: 'washroom', words: ['washroom', 'restroom', 'toilet', 'bathroom', 'wc', 'loo'] },
  { kind: 'elevator', words: ['elevator', 'lift', 'lifts'] },
  { kind: 'food_court', words: ['food court', 'food hall', 'foodcourt'] },
  { kind: 'cinema', words: ['cinema', 'movie', 'movies', 'theatre', 'theater', 'pvr', 'inox', 'multiplex'] },
  { kind: 'atm', words: ['atm', 'cash', 'bank'] },
  { kind: 'info_desk', words: ['info', 'information', 'help desk', 'concierge'] },
  { kind: 'first_aid', words: ['first aid', 'medical', 'doctor', 'pharmacy'] },
  { kind: 'exit', words: ['exit', 'leave', 'way out'] },
  { kind: 'entrance', words: ['entrance', 'entry'] },
  { kind: 'escalator', words: ['escalator'] },
  { kind: 'stairs', words: ['stairs', 'stairwell'] },
];

export function runRuleEngine(
  query: string,
  places: Place[],
  categories: Category[],
  opts: { hasParking: boolean; hasPosition: boolean }
): AssistantParsedQuery {
  const q = query.trim().toLowerCase();

  // 1. Parked car
  if (
    /\b(car|parked|parking|vehicle|slot|bike|motorcycle|scooter)\b/.test(q) &&
    /\b(where|find|my|car|parked|spot)\b/.test(q)
  ) {
    return {
      intent: 'find_car',
      place_name: null,
      category_slug: null,
      facility_kind: null,
      needs_position: false,
      reply: opts.hasParking
        ? 'Here is your saved parking location.'
        : 'You have not saved a parking spot yet.',
    };
  }

  const wantsNearest = /\b(nearest|closest|near me|nearby)\b/.test(q);

  // 2. Direct place name match
  const matchedPlace = places.find((p) => q.includes(p.name.toLowerCase()));
  if (matchedPlace) {
    const isRoute = /\b(how|reach|directions|route|go to|get to|way to)\b/.test(q);
    return {
      intent: isRoute ? 'route_to' : 'find_place',
      place_name: matchedPlace.name,
      category_slug: null,
      facility_kind: null,
      needs_position: isRoute && !opts.hasPosition,
      reply: `Found ${matchedPlace.name}.`,
    };
  }

  // 3. Explicit unknown brand check (e.g. "How do I reach PVR?")
  const reachMatch = q.match(/(?:reach|to|find|where is)\s+([a-z0-9 &'-]{2,30})\??$/i);
  if (reachMatch) {
    const requested = reachMatch[1].trim();
    if (/\b(pvr|inox|imax)\b/i.test(requested)) {
      return {
        intent: 'route_to',
        place_name: requested.toUpperCase(),
        category_slug: null,
        facility_kind: 'cinema',
        needs_position: false,
        reply: `${requested.toUpperCase()} is not in this mall, but we have a cinema here.`,
      };
    }
  }

  // 4. Facility keywords
  for (const fac of FACILITY_SYNONYMS) {
    if (fac.words.some((w) => q.includes(w))) {
      return {
        intent: 'nearest_facility',
        place_name: null,
        category_slug: null,
        facility_kind: fac.kind,
        needs_position: wantsNearest && !opts.hasPosition,
        reply: wantsNearest && !opts.hasPosition
          ? 'Set your current position first so I can find the closest one.'
          : `Showing ${fac.kind.replace('_', ' ')} options in this mall.`,
      };
    }
  }

  // 5. Category keywords
  for (const cat of categories) {
    if (
      q.includes(cat.name.toLowerCase()) ||
      q.includes(cat.slug) ||
      cat.keywords.some((k) => q.includes(k.toLowerCase()))
    ) {
      return {
        intent: 'find_category',
        place_name: null,
        category_slug: cat.slug,
        facility_kind: null,
        needs_position: false,
        reply: `Here are places in ${cat.name}.`,
      };
    }
  }

  // 6. Fallback fuzzy tag match
  const words = q.split(/\s+/).filter((w) => w.length >= 3);
  const tagMatches = places.filter((p) =>
    words.some((w) => p.name.toLowerCase().includes(w) || p.tags.some((t) => t.toLowerCase().includes(w)))
  );
  if (tagMatches.length > 0) {
    return {
      intent: 'find_place',
      place_name: tagMatches[0].name,
      category_slug: null,
      facility_kind: null,
      needs_position: false,
      reply: `Found ${tagMatches[0].name}.`,
    };
  }

  return {
    intent: 'unknown',
    place_name: null,
    category_slug: null,
    facility_kind: null,
    needs_position: false,
    reply: 'I could not find a matching store or facility in this mall. Try searching by store name or category.',
  };
}
