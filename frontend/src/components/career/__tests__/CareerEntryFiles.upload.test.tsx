import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CareerEditor from '../CareerEditor';
import { saveCareer } from '../careerData';
import {
  uploadCareerFile,
  listCareerFiles,
  deleteCareerFile,
  CareerFile,
} from '../../../shared/api/queries';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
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
jest.mock('../../../shared/api/queries', () => ({
  listCareerFiles: jest.fn(),
  uploadCareerFile: jest.fn(),
  deleteCareerFile: jest.fn(),
  reorderCareerFiles: jest.fn(),
}));

beforeEach(() => {
  jest.resetAllMocks();
  (listCareerFiles as jest.Mock).mockResolvedValue([]);
  (saveCareer as jest.Mock).mockResolvedValue({ id: 7 });
  (uploadCareerFile as jest.Mock)
    .mockResolvedValueOnce({
      id: 1,
      name: 'a.pdf',
      mime: 'application/pdf',
      size: 1,
      displayOrder: 0,
      revision: 1,
    } satisfies CareerFile)
    .mockResolvedValueOnce({
      id: 2,
      name: 'b.pdf',
      mime: 'application/pdf',
      size: 1,
      displayOrder: 1,
      revision: 1,
    } satisfies CareerFile);
});

it.each(['education', 'experience'] as const)(
  'uploads multiple %s attachments on save',
  async (type) => {
    const entry =
      type === 'education'
        ? {
            id: 7,
            category: 'Schule' as const,
            institution: 'School',
            field_of_study: 'Math',
            qualification: 'Degree',
            start_date: '2020-01-01',
            end_date: null,
          }
        : {
            id: 7,
            category: 'Arbeit' as const,
            employer: 'Company',
            position: 'Developer',
            responsibilities: 'Code',
            start_date: '2020-01-01',
            end_date: null,
          };
    const close = jest.fn();

    render(<CareerEditor type={type} category={entry.category} entry={entry} onClose={close} />);
    const input = await screen.findByLabelText('careerFiles.upload');
    const files = [
      new File(['a'], 'a.pdf', { type: 'application/pdf' }),
      new File(['b'], 'b.pdf', { type: 'application/pdf' }),
    ];

    expect(input).toHaveAttribute('multiple');
    fireEvent.change(input, { target: { files } });
    expect(uploadCareerFile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(uploadCareerFile).toHaveBeenNthCalledWith(1, type, 7, files[0], 1, 'a'.repeat(43));
    expect(uploadCareerFile).toHaveBeenNthCalledWith(2, type, 7, files[1], 1, 'a'.repeat(43));
  }
);

it('cancels without upload or removing existing files', async () => {
  (listCareerFiles as jest.Mock).mockResolvedValue([
    { id: 1, name: 'existing.pdf', mime: 'application/pdf', size: 1, revision: 1, displayOrder: 0 },
  ]);
  const entry = {
    id: 7,
    category: 'Schule' as const,
    institution: 'School',
    field_of_study: 'Math',
    qualification: 'Degree',
    start_date: '2020-01-01',
    end_date: null,
  };
  const close = jest.fn();

  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  fireEvent.click(await screen.findByRole('button', { name: 'careerFiles.delete existing.pdf' }));
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['a'], 'a.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'career.cancel' }));
  expect(close).toHaveBeenCalledTimes(1);
  expect(saveCareer).not.toHaveBeenCalled();
  expect(uploadCareerFile).not.toHaveBeenCalled();
  expect(deleteCareerFile).not.toHaveBeenCalled();
});
