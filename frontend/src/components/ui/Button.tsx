import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visuelle Variante, Default: primary (Brand). */
  variant?: ButtonVariant;
  /** Ladezustand: Spinner + disabled + aria-busy. */
  loading?: boolean;
  /** Optionales dekoratives Icon VOR dem Label, z. B. <ButtonIcon icon={faPlus} />. */
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-primary-600 text-white hover:bg-primary-700',
  secondary: 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
  danger: 'bg-danger-600 text-white hover:bg-danger-700',
  ghost: 'bg-transparent text-gray-700 hover:bg-gray-100',
};

const BASE_CLASSES =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium ' +
  'transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 ' +
  'disabled:cursor-not-allowed disabled:opacity-60';

/** Dekorativer Spinner (aria-hidden - der Zustand steht in aria-busy). */
const Spinner: React.FC = () => (
  <svg
    className="h-4 w-4 shrink-0 motion-safe:animate-spin"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z"
    />
  </svg>
);

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    loading = false,
    icon,
    className,
    type = 'button',
    disabled,
    children,
    'aria-busy': ariaBusy,
    ...props
  },
  ref
) {
  return (
    <button
      {...props}
      ref={ref}
      type={type}
      className={[BASE_CLASSES, VARIANT_CLASSES[variant], className].filter(Boolean).join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || ariaBusy}
    >
      {loading && <Spinner />}
      {icon && (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </button>
  );
});

export default Button;
