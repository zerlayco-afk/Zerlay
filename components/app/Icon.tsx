import {
  Footprints, Rocket, Sun, Flame, Timer, Swords, Zap, Crown, Medal, Gem, CalendarCheck, Leaf, Moon, Sparkles, Shield, Trophy, Star, Award,
  FolderCheck, Flag, Hourglass, Brain,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = { Footprints, Rocket, Sun, Flame, Timer, Swords, Zap, Crown, Medal, Gem, CalendarCheck, Leaf, Moon, Sparkles, Shield, Trophy, Star, Award, FolderCheck, Flag, Hourglass, Brain };

/** Renders a whitelisted Lucide icon by name (names come from the database catalog). */
export function Icon({ name, className = "size-5" }: { name: string; className?: string }) {
  const C = icons[name] ?? Award;
  return <C className={className} aria-hidden="true" />;
}
