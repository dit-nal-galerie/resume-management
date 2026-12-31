import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CareerPage from '../CareerPage';
import { useCareer } from '../useCareer';
import { saveCareer } from '../careerData';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../useCareer');
jest.mock('../../../shared/auth/sessionIdentity', () => ({
  useSessionIdentity: () => 1,
  useSessionSid: () => 'a'.repeat(43),
  useVerifiedSessionGeneration: () =>
    jest.requireActual('../../../shared/auth/sessionChanges').sessionGeneration(),
}));
jest.mock('../careerData', () => ({
  ...jest.requireActual('../careerData'),
  saveCareer: jest.fn(),
}));

it.each(['Schule', 'Arbeit'])(
  'stages attachments for a new %s entry and discards them on cancel',
  async (category) => {
    (saveCareer as jest.Mock).mockClear();
    const mutateAsync = jest.fn();

    (useCareer as jest.Mock).mockReturnValue({
      query: { isSuccess: true, data: [], refetch: jest.fn() },
      mutation: { mutateAsync, isPending: false },
      error: false,
      clearError: jest.fn(),
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    client.setQueryData(['verifiedSessionIdentity'], 1);
    render(
      <QueryClientProvider client={client}>
        <CareerPage />
      </QueryClientProvider>
    );
    const section = within(screen.getByRole('region', { name: `career.categories.${category}` }));

    fireEvent.click(
      section.getByRole('button', { name: `career.add career.categories.${category}` })
    );
    const dialog = within(screen.getByRole('dialog', { name: 'career.add' }));
    const input = await dialog.findByLabelText('careerFiles.upload');

    expect(input).toBeEnabled();
    fireEvent.change(input, {
      target: { files: [new File(['%PDF-1.4'], 'attachment.pdf', { type: 'application/pdf' })] },
    });
    expect(dialog.getByText('attachment.pdf')).toBeInTheDocument();
    expect(saveCareer).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'career.cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(saveCareer).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
  }
);
