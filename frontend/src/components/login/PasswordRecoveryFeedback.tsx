import React from 'react';
import { BackToLoginButton } from './BackToLoginButton';

type Props = {
  message: string;
  detail: string;
};

export function PasswordRecoveryConfirmation({ message, detail }: Props) {
  return (
    <div className="text-center">
      <div className="border-success-400 bg-success-100 text-success-700 mb-4 rounded border px-4 py-3">
        <p>{message}</p>
        <p className="mt-2">{detail}</p>
      </div>
      <BackToLoginButton variant="primary" />
    </div>
  );
}

export function PasswordRecoveryError({ message }: { message: string | null }) {
  return message ? (
    <div className="border-danger-400 bg-danger-100 text-danger-700 mb-4 rounded border px-4 py-3">
      {message}
    </div>
  ) : null;
}
