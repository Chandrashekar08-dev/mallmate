import {
  Accessibility,
  ArrowUpDown,
  Bath,
  CreditCard,
  DoorClosed,
  DoorOpen,
  Film,
  Footprints,
  HeartPulse,
  Info,
  MapPin,
  ShoppingBag,
  Utensils,
  type LucideIcon,
} from 'lucide-react';

export interface PlaceVisual {
  Icon: LucideIcon;
  bgClass: string;
  fgClass: string;
  label: string;
}

export function getPlaceVisual(kind: string): PlaceVisual {
  switch (kind) {
    case 'store':
      return { Icon: ShoppingBag, bgClass: 'bg-surface border-primary', fgClass: 'text-primary', label: 'Store' };
    case 'restaurant':
    case 'food_court':
      return { Icon: Utensils, bgClass: 'bg-surface border-parking', fgClass: 'text-parking', label: 'Dining' };
    case 'cinema':
      return { Icon: Film, bgClass: 'bg-surface border-primary', fgClass: 'text-primary', label: 'Cinema' };
    case 'washroom':
      return { Icon: Bath, bgClass: 'bg-surface border-muted', fgClass: 'text-text', label: 'Washroom' };
    case 'elevator':
      return { Icon: ArrowUpDown, bgClass: 'bg-primary border-primary', fgClass: 'text-primary-fg', label: 'Lift' };
    case 'escalator':
    case 'stairs':
      return { Icon: Footprints, bgClass: 'bg-surface border-muted', fgClass: 'text-muted', label: kind === 'escalator' ? 'Escalator' : 'Stairs' };
    case 'ramp':
      return { Icon: Accessibility, bgClass: 'bg-primary border-primary', fgClass: 'text-primary-fg', label: 'Ramp' };
    case 'entrance':
      return { Icon: DoorOpen, bgClass: 'bg-primary border-primary', fgClass: 'text-primary-fg', label: 'Entrance' };
    case 'exit':
      return { Icon: DoorClosed, bgClass: 'bg-danger border-danger', fgClass: 'text-danger-fg', label: 'Exit' };
    case 'atm':
      return { Icon: CreditCard, bgClass: 'bg-surface border-muted', fgClass: 'text-text', label: 'ATM' };
    case 'info_desk':
      return { Icon: Info, bgClass: 'bg-surface border-primary', fgClass: 'text-primary', label: 'Info' };
    case 'first_aid':
      return { Icon: HeartPulse, bgClass: 'bg-danger border-danger', fgClass: 'text-danger-fg', label: 'First Aid' };
    default:
      return { Icon: MapPin, bgClass: 'bg-surface border-border', fgClass: 'text-text', label: 'Place' };
  }
}
