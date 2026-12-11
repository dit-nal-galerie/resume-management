import React from 'react';
import { User } from '../../../../interfaces';

export interface AnredeOption {
  id: number;
  text: string;
}

// Gemeinsame Props für alle Formularfelder (für die Wiederverwendbarkeit)
interface FormFieldProps {
  label: React.ReactNode;
  htmlFor: string;
  children: React.ReactNode;
  errors?: Record<string, string>;
  error?: string;
  hint?: React.ReactNode;
}
export interface ProfileFormProps {
  formData: User;
  anredeOptions: AnredeOption[];
  onChange: (field: keyof User, value: string | number) => void;
  errors?: Record<string, string>;
}
export const inputClasses =
  'mt-1 block w-full px-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 hover:border-gray-400 transition duration-200 ease-in-out text-gray-800 placeholder-gray-400';
export const FormField: React.FC<FormFieldProps> = ({
  errors,
  error,
  hint,
  label,
  htmlFor,
  children,
}) => {
  const labelClasses = 'block text-sm font-medium text-gray-700 mb-1';
  const message = error || errors?.[htmlFor];
  const errorId = `${htmlFor}-error`;
  const hintId = `${htmlFor}-hint`;
  const content = React.Children.map(children, (child) => {
    if (
      !React.isValidElement<{
        id?: string;
        'aria-describedby'?: string;
        'aria-invalid'?: React.AriaAttributes['aria-invalid'];
      }>(child) ||
      child.props.id !== htmlFor
    ) {
      return child;
    }
    const describedBy =
      [child.props['aria-describedby'], hint && hintId, message && errorId]
        .filter(Boolean)
        .join(' ') || undefined;

    return React.cloneElement(child, {
      'aria-describedby': describedBy,
      'aria-invalid': message ? true : child.props['aria-invalid'],
    });
  });

  return (
    <div>
      <label htmlFor={htmlFor} className={labelClasses}>
        {label}
      </label>
      {content}
      {hint && (
        <p id={hintId} className="mt-1 text-sm text-gray-600">
          {hint}
        </p>
      )}
      {message && (
        <p id={errorId} role="alert" className="text-danger-600 mt-1 text-sm">
          {message}
        </p>
      )}
    </div>
  );
};
