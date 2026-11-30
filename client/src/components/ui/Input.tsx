import { forwardRef, type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, helperText, id, className = '', ...props },
  ref,
) {
  const inputId = id || props.name;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-semibold text-ink">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        className={`
          w-full h-12 px-4 rounded-xl bg-white border text-sm text-ink
          placeholder:text-mist transition-all duration-200
          focus:outline-none focus:ring-2 focus:ring-offset-1
          ${error
            ? 'border-error focus:border-error focus:ring-error/30'
            : 'border-sand-border focus:border-pine focus:ring-pine/20 hover:border-pine/40'
          }
          disabled:bg-sand-soft disabled:cursor-not-allowed disabled:text-slate
          ${className}
        `}
        {...props}
      />
      {error ? (
        <p className="text-xs text-error font-medium flex items-center gap-1">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-slate">{helperText}</p>
      ) : null}
    </div>
  );
});
