import React from 'react';

type Props = React.HTMLAttributes<HTMLDivElement>;

export default function SectionCard({ className, children, ...props }: Props) {
  return (
    <div
      className={['rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6', className]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}
