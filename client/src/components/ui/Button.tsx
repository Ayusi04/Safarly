import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

type ButtonVariant = 'primary' | 'secondary' | 'orange' | 'gold' | 'ghost' | 'danger' | 'outline-white';
type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-pine text-white hover:bg-pine-light active:bg-pine-dark shadow-pine/20 shadow-md focus-visible:ring-pine',
  secondary:
    'bg-white text-pine border border-sand-border hover:border-pine/30 hover:bg-sand-soft shadow-card focus-visible:ring-pine',
  orange:
    'bg-orange-brand text-white hover:bg-orange-light active:bg-orange-dark shadow-orange focus-visible:ring-orange-brand',
  gold:
    'bg-gold-brand text-pine font-semibold hover:bg-gold-light active:bg-gold-dark shadow-sm focus-visible:ring-gold-brand',
  ghost:
    'bg-transparent text-ink hover:bg-sand-soft focus-visible:ring-pine',
  danger:
    'bg-error text-white hover:bg-red-700 shadow-sm focus-visible:ring-error',
  'outline-white':
    'bg-transparent text-white border border-white/60 hover:bg-white/10 focus-visible:ring-white',
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: 'h-8 px-3 text-xs rounded-lg',
  sm: 'h-9 px-4 text-sm rounded-xl',
  md: 'h-11 px-5 text-sm rounded-xl',
  lg: 'h-12 px-6 text-base rounded-2xl',
  xl: 'h-14 px-8 text-base rounded-2xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`
        inline-flex items-center justify-center gap-2 font-semibold
        transition-all duration-200 ease-out
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2
        disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none
        select-none
        ${variantClasses[variant]}
        ${sizeClasses[size]}
        ${className}
      `}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
