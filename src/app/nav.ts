import { CalendarCheck, Dumbbell, FolderKanban, GraduationCap, Home, LayoutGrid, Settings, Target, Wallet, FileText, BarChart3, Repeat, BookOpen, Smile, type LucideIcon } from 'lucide-react';
import type { ModuleId } from '../core/config/config';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  module?: ModuleId;
}

/** The iPhone bottom bar: four destinations + "Plus". */
export const TABS: NavItem[] = [
  { path: '/', label: 'Accueil', icon: Home },
  { path: '/finances', label: 'Finances', icon: Wallet, module: 'finances' },
  { path: '/objectifs', label: 'Objectifs', icon: Target, module: 'goals' },
  { path: '/sport', label: 'Sport', icon: Dumbbell, module: 'sport' },
  { path: '/plus', label: 'Plus', icon: LayoutGrid },
];

/** Everything else, reachable from "Plus" (iPhone) or the sidebar (computer). */
export const SECONDARY: NavItem[] = [
  { path: '/organisation', label: 'Organisation', icon: CalendarCheck, module: 'organisation' },
  { path: '/projets', label: 'Projets et voyages', icon: FolderKanban, module: 'projects' },
  { path: '/administratif', label: 'Administratif et dates', icon: FileText, module: 'admin' },
  { path: '/culture', label: 'Culture et quiz', icon: GraduationCap, module: 'culture' },
  { path: '/statistiques', label: 'Statistiques', icon: BarChart3, module: 'stats' },
  { path: '/habitudes', label: 'Habitudes', icon: Repeat, module: 'habits' },
  { path: '/journal', label: 'Journal', icon: BookOpen, module: 'journal' },
  { path: '/humeur', label: 'Humeur', icon: Smile, module: 'mood' },
];

export const SETTINGS_ITEM: NavItem = { path: '/reglages', label: 'Réglages', icon: Settings };
export const ICON_COLORS: Record<string, string> = {
  finances: '#0f9d58', goals: '#f07800', sport: '#e5383b', organisation: '#0a7aff', projects: '#7c4dff',
  admin: '#8e8e93', culture: '#d6336c', stats: '#1098ad', habits: '#2f9e44', journal: '#a0522d', mood: '#f59f00',
};

