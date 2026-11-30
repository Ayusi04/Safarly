import type { ReactNode } from 'react';

type BadgeVariant = 'default' | 'pine' | 'orange' | 'gold' | 'success' | 'warning' | 'error' | 'white'
  // legacy aliases
  | 'forest' | 'sage' | 'amber' | 'terracotta';

interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}

const badgeClasses: Record<BadgeVariant, string> = {
  default:    'bg-sand-soft text-slate border border-sand-border',
  pine:       'bg-pine/10 text-pine border border-pine/20',
  orange:     'bg-orange-soft text-orange-dark border border-orange-brand/25',
  gold:       'bg-gold-soft text-gold-dark border border-gold-brand/30',
  success:    'bg-success-soft text-success border border-success/20',
  warning:    'bg-warning-soft text-warning border border-warning/20',
  error:      'bg-error-soft text-error border border-error/20',
  white:      'bg-white/15 text-white border border-white/30 backdrop-blur-sm',
  // legacy
  forest:     'bg-pine/10 text-pine border border-pine/20',
  sage:       'bg-success-soft text-success border border-success/20',
  amber:      'bg-warning-soft text-warning border border-warning/20',
  terracotta: 'bg-error-soft text-error border border-error/20',
};

export function Badge({ variant = 'default', className = '', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide ${badgeClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
