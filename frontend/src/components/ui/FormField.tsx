import React from 'react';
import { User } from '../../../../interfaces';

export interface AnredeOption {
  id: number;
  text: string;
}

// Gemeinsame Props für alle Formularfelder (für die Wiederverwendbarkeit)
interface FormFieldProps {
  label: React.ReactNode; // vorher: string
  htmlFor: string;
  children: React.ReactNode;
  errors?: Record<string, string>;
}
export interface ProfileFormProps {
  formData: User;
  anredeOptions: AnredeOption[];
  onChange: (field: keyof User, value: string | number) => void;
  errors?: Record<string, string>;
}
export const getInputClasses = (invalid = false) =>
  `mt-1 block w-full rounded-lg border px-4 py-2 text-gray-800 placeholder-gray-400 shadow-sm transition duration-200 ease-in-out focus:outline-none focus:ring-2 ${
    invalid
      ? 'border-danger-600 focus:ring-danger-600'
      : 'border-gray-300 hover:border-gray-400 focus:border-primary-500 focus:ring-primary-500'
  }`;

export const inputClasses = getInputClasses();

export const FormField: React.FC<FormFieldProps> = ({ errors, label, htmlFor, children }) => {
  const labelClasses = 'block text-sm font-medium text-gray-700 mb-1';

  return (
    <div>
      <label htmlFor={htmlFor} className={labelClasses}>
        {label}
      </label>
      {children}
      {errors?.[htmlFor] && <div className="text-danger-600 text-sm">{errors?.[htmlFor]}</div>}
    </div>
  );
};
