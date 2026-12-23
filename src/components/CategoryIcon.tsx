import React from 'react';
import {
  Briefcase,
  Building2,
  Car,
  Cigarette,
  Coffee,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  MoreHorizontal,
  Percent,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Star,
  Store,
  Users,
  Utensils,
} from 'lucide-react';
import { TransactionType } from '../types/khata';

interface CategoryStyle {
  icon: React.ComponentType<{ className?: string }>;
  bg: string;
  fg: string;
  tileBg: string;
}

const STYLES: Record<string, CategoryStyle> = {
  Salary: { icon: Briefcase, bg: 'bg-amber-500/18', fg: 'text-amber-300', tileBg: 'from-amber-500/90 to-orange-600/90' },
  Business: { icon: Store, bg: 'bg-fuchsia-500/18', fg: 'text-fuchsia-300', tileBg: 'from-purple-700/80 to-fuchsia-900/80' },
  Freelance: { icon: Laptop, bg: 'bg-indigo-500/18', fg: 'text-indigo-300', tileBg: 'from-indigo-700/80 to-slate-900/80' },
  Gift: { icon: Gift, bg: 'bg-sky-500/18', fg: 'text-sky-300', tileBg: 'from-sky-700/80 to-blue-900/80' },
  Interest: { icon: Percent, bg: 'bg-cyan-500/18', fg: 'text-cyan-300', tileBg: 'from-cyan-700/80 to-teal-900/80' },
  Rent: { icon: Home, bg: 'bg-emerald-500/18', fg: 'text-emerald-300', tileBg: 'from-emerald-700/80 to-teal-900/80' },
  Bonus: { icon: Star, bg: 'bg-yellow-500/18', fg: 'text-yellow-300', tileBg: 'from-yellow-700/80 to-amber-900/80' },
  'Mobile bill From Company': { icon: Smartphone, bg: 'bg-pink-500/18', fg: 'text-pink-300', tileBg: 'from-pink-700/80 to-rose-900/80' },
  Food: { icon: Utensils, bg: 'bg-rose-500/18', fg: 'text-rose-300', tileBg: 'from-rose-600/90 to-red-800/90' },
  Groceries: { icon: ShoppingCart, bg: 'bg-orange-500/18', fg: 'text-orange-300', tileBg: 'from-orange-600/80 to-amber-900/80' },
  Transport: { icon: Car, bg: 'bg-sky-500/18', fg: 'text-sky-300', tileBg: 'from-sky-600/80 to-blue-900/80' },
  Shopping: { icon: ShoppingBag, bg: 'bg-pink-500/18', fg: 'text-pink-300', tileBg: 'from-pink-600/80 to-purple-900/80' },
  Bills: { icon: Receipt, bg: 'bg-violet-500/18', fg: 'text-violet-300', tileBg: 'from-violet-600/80 to-indigo-900/80' },
  Health: { icon: HeartPulse, bg: 'bg-red-500/18', fg: 'text-red-300', tileBg: 'from-red-600/80 to-rose-900/80' },
  Education: { icon: GraduationCap, bg: 'bg-blue-500/18', fg: 'text-blue-300', tileBg: 'from-blue-600/80 to-indigo-900/80' },
  Entertainment: { icon: Star, bg: 'bg-purple-500/18', fg: 'text-purple-300', tileBg: 'from-purple-600/80 to-violet-900/80' },
  Family: { icon: Users, bg: 'bg-teal-500/18', fg: 'text-teal-300', tileBg: 'from-teal-600/80 to-emerald-900/80' },
  Mobile: { icon: Smartphone, bg: 'bg-cyan-500/18', fg: 'text-cyan-300', tileBg: 'from-cyan-600/80 to-slate-900/80' },
  Cigarette: { icon: Cigarette, bg: 'bg-amber-500/18', fg: 'text-amber-300', tileBg: 'from-amber-700/80 to-stone-900/80' },
  Other: { icon: MoreHorizontal, bg: 'bg-slate-500/20', fg: 'text-slate-300', tileBg: 'from-stone-700/80 to-slate-900/80' },
};

export function getCategoryStyle(name: string, type: TransactionType): CategoryStyle {
  if (STYLES[name]) return STYLES[name];
  if (name.toLowerCase().includes('bank')) {
    return { icon: Building2, bg: 'bg-emerald-500/18', fg: 'text-emerald-300', tileBg: 'from-emerald-700/80 to-slate-900/80' };
  }
  if (name.toLowerCase().includes('coffee') || name.toLowerCase().includes('tea')) {
    return { icon: Coffee, bg: 'bg-amber-500/18', fg: 'text-amber-300', tileBg: 'from-amber-700/80 to-slate-900/80' };
  }
  return type === 'income'
    ? { icon: Briefcase, bg: 'bg-emerald-500/18', fg: 'text-emerald-300', tileBg: 'from-emerald-700/80 to-slate-900/80' }
    : { icon: Receipt, bg: 'bg-rose-500/18', fg: 'text-rose-300', tileBg: 'from-rose-700/80 to-slate-900/80' };
}

export const CategoryIcon: React.FC<{ name: string; type: TransactionType; size?: 'sm' | 'md' }> = ({
  name,
  type,
  size = 'md',
}) => {
  const style = getCategoryStyle(name, type);
  const Icon = style.icon;
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-10 w-10 rounded-xl';
  const ic = size === 'sm' ? 'h-4 w-4' : 'h-4.5 w-4.5';
  return (
    <div className={`${box} ${style.bg} ${style.fg} flex shrink-0 items-center justify-center border border-white/5`}>
      <Icon className={ic} />
    </div>
  );
};
