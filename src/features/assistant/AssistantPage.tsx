import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Car, Crosshair, MapPin, Navigation, QrCode, Send, Sparkles, Search } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import type { Place } from '@/features/malls/types';
import { useParkingStore } from '@/features/parking/parkingStore';
import { usePositionStore } from '@/features/position/positionStore';
import { usePreferencesStore } from '@/features/settings/preferencesStore';
import { nearest } from '@/features/routing/router';
import { runRuleEngine, type AssistantParsedQuery } from '@/features/assistant/rules';
import { supabase } from '@/lib/supabase';
import { recordEvent } from '@/lib/analytics';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: 'AI' | 'Keyword search';
  places?: Place[];
  needsPosition?: boolean;
  showCarCard?: boolean;
}

const SUGGESTIONS = [
  'Find the nearest food court',
  'Where can I buy shoes?',
  'Find a washroom near me',
  'How do I reach PVR?',
  'Where is my parked car?',
  'Find the nearest elevator',
];

export function AssistantPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: bundle, isLoading } = useMallBundle(slug);
  const activeSession = useParkingStore((s) => s.activeSession);
  const positionFix = usePositionStore((s) => s.fix);
  const accessibleRoutes = usePreferencesStore((s) => s.accessibleRoutes);

  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me to find a store, nearest washroom, food court, lift, or your parked car.',
    },
  ]);

  if (isLoading || !bundle) {
    return <div className="h-64 animate-pulse rounded-[20px] border border-border bg-surface" />;
  }

  const hasParking = Boolean(activeSession && activeSession.mallId === bundle.mall.id);
  const hasPosition = Boolean(positionFix && positionFix.mallId === bundle.mall.id);
  const floorMap = new Map(bundle.floors.map((f) => [f.id, f.code]));

  const resolvePlacesFromIntent = (parsed: AssistantParsedQuery): { places: Place[]; reply: string; showCarCard: boolean } => {
    if (parsed.intent === 'find_car') {
      return {
        places: [],
        reply: hasParking
          ? `Your vehicle is parked at ${activeSession!.floorCode} · Zone ${activeSession!.zoneCode} · Slot ${activeSession!.slotLabel}.`
          : 'You do not have an active parking session saved.',
        showCarCard: hasParking,
      };
    }

    let matched: Place[] = [];

    if (parsed.place_name) {
      const targetLower = parsed.place_name.toLowerCase();
      matched = bundle.places.filter((p) => p.name.toLowerCase().includes(targetLower));
      if (matched.length === 0 && parsed.facility_kind) {
        matched = bundle.places.filter((p) => p.kind === parsed.facility_kind);
        return {
          places: matched,
          reply: `${parsed.place_name} is not in ${bundle.mall.name}. Here is the cinema available here:`,
          showCarCard: false,
        };
      }
      if (matched.length === 0) {
        return {
          places: [],
          reply: `"${parsed.place_name}" is not in ${bundle.mall.name}.`,
          showCarCard: false,
        };
      }
    } else if (parsed.category_slug) {
      const cat = bundle.categories.find((c) => c.slug === parsed.category_slug);
      if (cat) {
        matched = bundle.places.filter((p) => p.category_id === cat.id);
      }
    } else if (parsed.facility_kind) {
      matched = bundle.places.filter((p) => p.kind === parsed.facility_kind);
    }

    // If user has a position and we have multiple candidates, sort/pick nearest with real Dijkstra
    if (hasPosition && positionFix && matched.length > 1) {
      const candidates = matched.filter((p) => Boolean(p.node_id)).map((p) => p.node_id!);
      const nearestHit = nearest(
        bundle.navNodes,
        bundle.navEdges,
        bundle.floors,
        positionFix.nodeId,
        candidates,
        { accessible: accessibleRoutes }
      );
      if (nearestHit) {
        const bestPlace = matched.find((p) => p.node_id === nearestHit.targetNodeId);
        if (bestPlace) {
          matched = [bestPlace, ...matched.filter((p) => p.id !== bestPlace.id)];
        }
      }
    }

    return {
      places: matched.slice(0, 5),
      reply: parsed.reply,
      showCarCard: false,
    };
  };

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || busy) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    void recordEvent(bundle.mall.id, 'assistant_query');

    let parsed: AssistantParsedQuery | null = null;
    let mode: 'AI' | 'Keyword search' = 'Keyword search';

    if (typeof navigator === 'undefined' || navigator.onLine) {
      try {
        const { data, error } = await supabase.functions.invoke('assistant-query', {
          body: {
            mall_id: bundle.mall.id,
            query: trimmed,
            has_parking: hasParking,
            has_position: hasPosition,
          },
        });
        if (!error && data?.mode === 'ai' && data?.result) {
          parsed = data.result as AssistantParsedQuery;
          mode = 'AI';
        }
      } catch {
        // Fallback to rule engine
      }
    }

    if (!parsed) {
      parsed = runRuleEngine(trimmed, bundle.places, bundle.categories, {
        hasParking,
        hasPosition,
      });
      mode = 'Keyword search';
    }

    const { places, reply, showCarCard } = resolvePlacesFromIntent(parsed);

    const botMsg: ChatMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      text: reply,
      mode,
      places,
      needsPosition: parsed.needs_position && !hasPosition,
      showCarCard,
    };

    setMessages((prev) => [...prev, botMsg]);
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold tracking-tight">Mall Assistant</h1>
      </div>

      {/* Suggestion chips */}
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void ask(s)}
            className="min-h-[44px] rounded-[12px] border border-border bg-surface px-3 text-[13px] font-medium text-text hover:border-primary"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div className="space-y-3">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-[20px] border p-4 ${
              m.role === 'user'
                ? 'ml-8 border-primary bg-primary text-primary-fg'
                : 'mr-4 border-border bg-surface text-text'
            }`}
          >
            {m.mode && (
              <div className="mb-1.5 inline-flex items-center gap-1 rounded-[8px] border border-border bg-bg px-2 py-0.5 text-[12px] font-medium text-muted">
                {m.mode === 'AI' ? (
                  <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
                ) : (
                  <Search className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{m.mode}</span>
              </div>
            )}

            <p className="text-[15px]">{m.text}</p>

            {m.needsPosition && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to={`/m/${bundle.mall.slug}/scan?intent=locate`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-primary px-3 text-[13px] font-semibold text-primary-fg"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>Scan locator QR</span>
                </Link>
                <Link
                  to={`/m/${bundle.mall.slug}/map`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-border bg-bg px-3 text-[13px] font-medium text-text"
                >
                  <Crosshair className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Pick on map</span>
                </Link>
              </div>
            )}

            {m.showCarCard && (
              <div className="mt-3">
                <Link
                  to={`/m/${bundle.mall.slug}/parking`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-parking px-4 text-[13px] font-semibold text-parking-fg"
                >
                  <Car className="h-4 w-4" aria-hidden="true" />
                  <span>Open Find My Car</span>
                </Link>
              </div>
            )}

            {m.places && m.places.length > 0 && (
              <ul className="mt-3 space-y-2">
                {m.places.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-[12px] border border-border bg-bg p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold">{p.name}</div>
                      <div className="flex items-center gap-1 text-[13px] text-muted">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Floor {floorMap.get(p.floor_id) ?? ''}
                          {p.unit_number ? ` · Unit ${p.unit_number}` : ''}
                        </span>
                      </div>
                    </div>
                    <Link
                      to={`/m/${bundle.mall.slug}/route?to=${p.id}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-primary px-3 text-[13px] font-semibold text-primary-fg"
                    >
                      <Navigation className="h-4 w-4" aria-hidden="true" />
                      <span>Route</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about stores, washrooms, parking..."
          aria-label="Ask the assistant"
          className="min-h-[48px] flex-1 rounded-[12px] border border-border bg-surface px-3 text-[15px]"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          aria-label="Send question"
          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-[12px] bg-primary px-4 text-primary-fg disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
