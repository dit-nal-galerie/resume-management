import React from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/solid';

type SelectControlProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  compact?: boolean;
};

const SelectControl = React.forwardRef<HTMLSelectElement, SelectControlProps>(
  ({ children, className = '', compact = false, ...props }, ref) => (
    <div className={compact ? 'relative inline-flex' : 'relative w-full'}>
      <select
        {...props}
        ref={ref}
        className={`${className} appearance-none ${compact ? 'pl-2 pr-8' : 'pl-3 pr-8'}`}
      >
        {children}
      </select>
      <ChevronDownIcon
        className="pointer-events-none absolute right-2 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-600"
        aria-hidden="true"
      />
    </div>
  )
);

SelectControl.displayName = 'SelectControl';

export default SelectControl;
