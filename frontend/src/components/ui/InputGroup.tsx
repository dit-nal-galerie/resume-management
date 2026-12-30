import React, { forwardRef, useId } from 'react';
import { useTranslation } from 'react-i18next';

export interface InputGroupProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'disabled'> {
  label: string;
  optional?: boolean;
  isDisabled?: boolean;
  action?: React.ReactNode;
  visuallyHidden?: boolean;
}

const InputGroup = forwardRef<HTMLInputElement, InputGroupProps>(function InputGroup(
  { label, optional, isDisabled, id, className = '', action, visuallyHidden, ...props },
  ref
) {
  const generatedId = useId();
  const { t } = useTranslation();
  const inputId = id ?? generatedId;

  return (
    <div className="min-w-0 space-y-2">
      <label htmlFor={inputId} className="block text-sm font-medium">
        {label} {optional && <span>({t('fileUpload.optional')})</span>}
      </label>
      {action}
      <input
        {...props}
        ref={ref}
        id={inputId}
        disabled={isDisabled}
        className={`${visuallyHidden ? 'sr-only' : 'min-h-11 w-full rounded border px-3 text-sm'} ${className}`}
      />
    </div>
  );
});

export default InputGroup;
