// src/components/ui/Button.tsx
// H-02: einheitlicher Aktions-Button mit Design-Tokens statt Einmal-Klassen
// wie bg-blue-500 / bg-gray-500. Rein praesentativ (SRP): kein Laden von
// Daten, keine i18n-Texte - Labels kommen als Children vom Aufrufer.
//
// Beziehungen:
// - ButtonIcon (H-01) bleibt bestehen und wird NICHT ersetzt: es liefert nur
//   das dekorative FontAwesome-Icon (aria-hidden) und wird per `icon`-Slot
//   in diesen Button eingehangen.
// - Link-Aktionen (Text-Buttons wie "Zurueck zum Login") bleiben bewusst
//   rohe <button>-Elemente mit text-primary-* (Hover-Unterstreichung wuerde
//   durch die gepolsterte Button-Box zerstoert werden).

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

// Kontrast geprueft (WCAG AA, Text auf Flaechen-Hintergrund):
// primary-600/danger-600 + Weiss = 4.54:1 bzw. 4.83:1, gray-700 auf Weiss = 10.4:1.
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-primary-600 text-white hover:bg-primary-700 focus-visible:ring-primary-300',
  secondary:
    'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 focus-visible:ring-gray-300',
  danger: 'bg-danger-600 text-white hover:bg-danger-700 focus-visible:ring-danger-300',
  ghost: 'bg-transparent text-gray-700 hover:bg-gray-100 focus-visible:ring-gray-300',
};

// min-h-11 = 44px: uebertroffenes H-02-Minimum (h-10/40px) UND Touch-Target-
// Regel aus AGENTS.md (>=44x44px). Focus-Ring immer sichtbar (focus-visible).
const BASE_CLASSES =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium ' +
  'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ' +
  'disabled:cursor-not-allowed disabled:opacity-60';

/** Dekorativer Spinner (aria-hidden - der Zustand steht in aria-busy). */
const Spinner: React.FC = () => (
  <svg className="h-4 w-4 shrink-0 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z"
    />
  </svg>
);

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', loading = false, icon, className, type, disabled, children, ...props },
  ref
) {
  return (
    <button
      {...props}
      ref={ref}
      type={type}
      className={[BASE_CLASSES, VARIANT_CLASSES[variant], className].filter(Boolean).join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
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
