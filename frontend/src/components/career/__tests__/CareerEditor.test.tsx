import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CareerEditor from '../CareerEditor';
import { saveCareer } from '../careerData';
import {
  deleteCareerFile,
  downloadCareerFile,
  listCareerFiles,
  reorderCareerFiles,
  uploadCareerFile,
} from '../../../shared/api/queries';
import { ApiError } from '../../../shared/api/apiRequest';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
let mockSid: string | undefined = 'a'.repeat(43);
let mockGeneration: number | undefined;

jest.mock('../../../shared/auth/sessionIdentity', () => ({
  useSessionIdentity: () => 5,
  useSessionSid: () => mockSid,
  useVerifiedSessionGeneration: () =>
    mockGeneration ?? jest.requireActual('../../../shared/auth/sessionChanges').sessionGeneration(),
}));
jest.mock('../careerData', () => ({
  ...jest.requireActual('../careerData'),
  saveCareer: jest.fn(),
}));
jest.mock('../../../shared/api/queries', () => ({
  listCareerFiles: jest.fn(),
  deleteCareerFile: jest.fn(),
  uploadCareerFile: jest.fn(),
  reorderCareerFiles: jest.fn(),
  downloadCareerFile: jest.fn(),
}));

const entry = {
  id: 8,
  category: 'Schule' as const,
  institution: 'School',
  field_of_study: 'Math',
  qualification: 'Degree',
  start_date: '2020-01-01',
  end_date: null,
};
const file = (id: number) => ({
  id,
  name: `${id}.pdf`,
  mime: 'application/pdf',
  size: 1,
  revision: 1,
  displayOrder: id,
});
const close = jest.fn();

beforeEach(() => {
  jest.resetAllMocks();
  mockSid = 'a'.repeat(43);
  mockGeneration = undefined;
  (listCareerFiles as jest.Mock).mockResolvedValue([file(1), file(2)]);
  (saveCareer as jest.Mock).mockResolvedValue(entry);
  (deleteCareerFile as jest.Mock).mockResolvedValue(undefined);
  (uploadCareerFile as jest.Mock).mockResolvedValue(file(3));
  (reorderCareerFiles as jest.Mock).mockResolvedValue(undefined);
});

it('asks for a fresh login for a verified session without a sid before creating anything', () => {
  mockSid = undefined;
  render(<CareerEditor type="education" category="Schule" onClose={close} />);
  expect(screen.getByRole('alert')).toHaveTextContent('careerDraft.signInAgain');
  expect(screen.getByRole('button', { name: 'career.save' })).toBeDisabled();
  expect(listCareerFiles).not.toHaveBeenCalled();
  expect(saveCareer).not.toHaveBeenCalled();
});

it('shows preparation rather than an attachment error during session revalidation', () => {
  mockSid = undefined;
  mockGeneration = -1;
  render(<CareerEditor type="education" category="Schule" onClose={close} />);
  expect(screen.getByRole('status')).toHaveTextContent('careerDraft.loading');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(listCareerFiles).not.toHaveBeenCalled();
});

it('reports failure to load existing attachments without opening an incomplete draft', async () => {
  (listCareerFiles as jest.Mock).mockRejectedValue(new Error('network'));
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('careerDraft.loadFilesError');
  expect(screen.getByRole('button', { name: 'career.save' })).toBeDisabled();
  expect(saveCareer).not.toHaveBeenCalled();
});

it('shows preview buttons for saved and newly staged PDFs in the editor', async () => {
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  expect(await screen.findByRole('button', { name: 'careerFiles.preview 1.pdf' })).toBeVisible();
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['pdf'], 'new.pdf', { type: 'application/pdf' })] },
  });
  expect(screen.getByRole('button', { name: 'careerFiles.preview new.pdf' })).toBeVisible();
  expect(downloadCareerFile).not.toHaveBeenCalled();
  expect(uploadCareerFile).not.toHaveBeenCalled();
});

it.each(['image/svg+xml', 'text/html', ''])(
  'rejects a mixed selection containing unsupported type %s before staging or upload',
  async (type) => {
    render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
    const input = await screen.findByLabelText('careerFiles.upload');

    fireEvent.change(input, {
      target: {
        files: [
          new File(['%PDF-1.4'], 'valid.pdf', { type: 'application/pdf' }),
          new File(['<script>'], 'bad.svg', { type }),
        ],
      },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('careerFiles.invalidType');
    expect(screen.queryByText('bad.svg')).not.toBeInTheDocument();
    expect(screen.queryByText('valid.pdf')).not.toBeInTheDocument();
    expect(uploadCareerFile).not.toHaveBeenCalled();
    fireEvent.change(input, {
      target: { files: [new File(['%PDF-1.4'], 'valid.pdf', { type: 'application/pdf' })] },
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('valid.pdf')).toBeInTheDocument();
  }
);

it('opens and closes saved and staged image previews without persisting changes', async () => {
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;

  URL.createObjectURL = jest.fn(() => 'blob:preview');
  URL.revokeObjectURL = jest.fn();
  (listCareerFiles as jest.Mock).mockResolvedValue([
    { ...file(1), name: 'saved.png', mime: 'image/png' },
  ]);
  (downloadCareerFile as jest.Mock).mockResolvedValue(new Blob(['image']));
  const view = render(
    <CareerEditor type="education" category="Schule" entry={entry} onClose={close} />
  );
  const saved = await screen.findByRole('button', { name: 'careerFiles.preview saved.png' });

  fireEvent.click(saved);
  expect(await screen.findByAltText('saved.png')).toBeVisible();
  fireEvent.click(saved);
  expect(screen.queryByAltText('saved.png')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['image'], 'new.png', { type: 'image/png' })] },
  });
  const staged = screen.getByRole('button', { name: 'careerFiles.preview new.png' });

  fireEvent.click(staged);
  expect(screen.getByAltText('new.png')).toBeVisible();
  fireEvent.click(staged);
  expect(screen.queryByAltText('new.png')).not.toBeInTheDocument();
  expect(uploadCareerFile).not.toHaveBeenCalled();
  expect(deleteCareerFile).not.toHaveBeenCalled();
  view.unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalled();
  URL.createObjectURL = create;
  URL.revokeObjectURL = revoke;
});

it('stages selection, removal and sorting until cancel', async () => {
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  await screen.findByText('1.pdf');
  fireEvent.click(screen.getByRole('button', { name: 'careerFiles.delete 1.pdf' }));
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['a'], 'new.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'careerFiles.moveUp new.pdf' }));
  fireEvent.click(screen.getByRole('button', { name: 'career.cancel' }));
  expect(close).toHaveBeenCalledTimes(1);
  expect(saveCareer).not.toHaveBeenCalled();
  expect(deleteCareerFile).not.toHaveBeenCalled();
  expect(uploadCareerFile).not.toHaveBeenCalled();
  expect(reorderCareerFiles).not.toHaveBeenCalled();
});

it('discards staged files on Escape without a mutation', async () => {
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  await screen.findByText('1.pdf');
  fireEvent.click(screen.getByRole('button', { name: 'careerFiles.delete 1.pdf' }));
  fireEvent.keyDown(document.activeElement || document.body, { key: 'Escape', code: 'Escape' });
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(saveCareer).not.toHaveBeenCalled();
  expect(deleteCareerFile).not.toHaveBeenCalled();
});

it('saves staged changes with a complete snapshot and ordering', async () => {
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  await screen.findByText('1.pdf');
  fireEvent.click(screen.getByRole('button', { name: 'careerFiles.delete 1.pdf' }));
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['a'], 'new.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'careerFiles.moveUp new.pdf' }));
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(deleteCareerFile).toHaveBeenCalledWith(
    'education',
    8,
    1,
    5,
    [file(1), file(2)],
    'a'.repeat(43)
  );
  expect(reorderCareerFiles).toHaveBeenCalledWith(
    'education',
    8,
    [file(3), file(2)],
    5,
    'a'.repeat(43)
  );
});

it('blocks retry after an unknown result and warns about confirmed partial changes', async () => {
  (deleteCareerFile as jest.Mock).mockRejectedValue(new ApiError(500, 'error'));
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  await screen.findByText('1.pdf');
  fireEvent.click(screen.getByRole('button', { name: 'careerFiles.delete 1.pdf' }));
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  expect(await screen.findByText('careerDraft.unknown')).toBeInTheDocument();
  expect(screen.getByText('careerDraft.partial')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'career.save' })).toBeDisabled();
  expect(close).not.toHaveBeenCalled();
});

it('allows correcting a rejected initial write and saving again', async () => {
  (saveCareer as jest.Mock).mockRejectedValueOnce(new ApiError(400, 'invalid'));
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  const institution = await screen.findByLabelText(/career.fields.institution/);

  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  expect(await screen.findByText('careerDraft.rejected')).toBeInTheDocument();
  expect(institution).toBeEnabled();
  fireEvent.change(institution, { target: { value: 'Corrected' } });
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(saveCareer).toHaveBeenCalledTimes(2);
});

it('blocks retry and reports partial changes after a rejected upload', async () => {
  (uploadCareerFile as jest.Mock).mockRejectedValue(
    new ApiError(413, 'backend.error.validation.quotaExceeded')
  );
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  await screen.findByText('1.pdf');
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['a'], 'new.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  expect(await screen.findByText('careerDraft.rejectedBlocked')).toBeInTheDocument();
  expect(screen.getByText('careerDraft.partial')).toBeInTheDocument();
  expect(screen.getByText('careerFiles.quotaExceeded')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'career.save' })).toBeDisabled();
  expect(screen.getByText('new.pdf')).toBeInTheDocument();
  expect(uploadCareerFile).toHaveBeenCalledTimes(1);
});

it('allows files on a new entry and creates it only on save', async () => {
  render(<CareerEditor type="education" category="Schule" onClose={close} />);
  const institution = await screen.findByLabelText(/career.fields.institution/);

  fireEvent.change(institution, { target: { value: 'School' } });
  fireEvent.change(screen.getByLabelText(/career.fields.field_of_study/), {
    target: { value: 'Math' },
  });
  fireEvent.change(screen.getByLabelText(/career.fields.qualification/), {
    target: { value: 'Degree' },
  });
  fireEvent.change(screen.getByLabelText(/career.fields.start_date/), {
    target: { value: '2020-01-01' },
  });
  const form = institution.closest('form')!;
  const submit = jest.fn((event: Event) => event.preventDefault());

  form.addEventListener('submit', submit);
  fireEvent.click(screen.getByRole('button', { name: 'fileUpload.add' }));
  expect(submit).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['a'], 'new.pdf', { type: 'application/pdf' })] },
  });
  expect(screen.getByText('new.pdf')).toBeInTheDocument();
  expect(institution).toHaveValue('School');
  expect(screen.getByRole('button', { name: 'fileUpload.add' })).toHaveAttribute('type', 'button');
  expect(saveCareer).not.toHaveBeenCalled();
  expect(uploadCareerFile).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(uploadCareerFile).toHaveBeenCalledWith(
    'education',
    8,
    expect.any(File),
    5,
    'a'.repeat(43)
  );
});

it('previews staged images and revokes their object URL on cancel', async () => {
  const previousCreate = URL.createObjectURL;
  const previousRevoke = URL.revokeObjectURL;

  URL.createObjectURL = jest.fn(() => 'blob:preview');
  URL.revokeObjectURL = jest.fn();
  const { unmount } = render(<CareerEditor type="education" category="Schule" onClose={close} />);

  await screen.findByLabelText('careerFiles.upload');
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['image'], 'photo.png', { type: 'image/png' })] },
  });
  expect(
    screen.getByRole('button', { name: 'careerFiles.preview photo.png' }).querySelector('img')
  ).toHaveAttribute('src', 'blob:preview');
  expect(screen.getByText('photo.png')).toBeInTheDocument();
  expect(saveCareer).not.toHaveBeenCalled();
  expect(uploadCareerFile).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'career.cancel' }));
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  URL.createObjectURL = previousCreate;
  URL.revokeObjectURL = previousRevoke;
});

it('loads a saved image with the verified session and releases it on removal', async () => {
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;

  URL.createObjectURL = jest.fn(() => 'blob:saved');
  URL.revokeObjectURL = jest.fn();
  const image = { ...file(1), name: 'saved.png', mime: 'image/png' };

  (listCareerFiles as jest.Mock).mockResolvedValue([image, file(2)]);
  const blob = new Blob(['image'], { type: 'image/png' });

  (downloadCareerFile as jest.Mock).mockResolvedValue(blob);
  const { unmount } = render(
    <CareerEditor type="education" category="Schule" entry={entry} onClose={close} />
  );

  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'careerFiles.preview saved.png' }).querySelector('img')
    ).toHaveAttribute('src', 'blob:saved')
  );
  expect(downloadCareerFile).toHaveBeenCalledWith('education', 8, 1, 5, 'a'.repeat(43));
  expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
  const remove = screen.getByRole('button', { name: 'careerFiles.delete saved.png' });

  expect(remove).toHaveTextContent('');
  expect(remove.querySelector('svg')).toHaveAttribute('data-icon', 'trash-can');
  expect(
    screen.getByRole('button', { name: 'careerFiles.moveDown saved.png' }).querySelector('svg')
  ).toHaveAttribute('data-icon', 'chevron-down');
  fireEvent.click(remove);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:saved');
  expect(deleteCareerFile).not.toHaveBeenCalled();
  unmount();
  URL.createObjectURL = create;
  URL.revokeObjectURL = revoke;
});

it('handles saved image errors without affecting the draft', async () => {
  (listCareerFiles as jest.Mock).mockResolvedValue([
    { ...file(1), name: 'saved.png', mime: 'image/png' },
  ]);
  (downloadCareerFile as jest.Mock).mockRejectedValue(new Error('network'));
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  expect(await screen.findByText('careerFiles.error')).toBeInTheDocument();
  expect(screen.getByText('saved.png')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'career.save' })).toBeEnabled();
});

it('does not expose late saved image data after session revalidation begins', async () => {
  const create = URL.createObjectURL;

  URL.createObjectURL = jest.fn(() => 'blob:late');
  let resolve!: (blob: Blob) => void;

  (listCareerFiles as jest.Mock).mockResolvedValue([
    { ...file(1), name: 'saved.png', mime: 'image/png' },
  ]);
  (downloadCareerFile as jest.Mock).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    })
  );
  const { rerender, unmount } = render(
    <CareerEditor type="education" category="Schule" entry={entry} onClose={close} />
  );

  await waitFor(() => expect(downloadCareerFile).toHaveBeenCalled());
  mockGeneration = -1;
  rerender(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  resolve(new Blob(['image'], { type: 'image/png' }));
  await waitFor(() => expect(screen.queryByAltText('saved.png')).not.toBeInTheDocument());
  expect(URL.createObjectURL).not.toHaveBeenCalled();
  unmount();
  URL.createObjectURL = create;
});

it('disables dismissal and editing while saving', async () => {
  let resolve!: (value: typeof entry) => void;

  (saveCareer as jest.Mock).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    })
  );
  render(<CareerEditor type="education" category="Schule" entry={entry} onClose={close} />);
  await screen.findByText('1.pdf');
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  expect(screen.getByRole('button', { name: 'career.cancel' })).toBeDisabled();
  expect(screen.getByLabelText(/career.fields.institution/)).toBeDisabled();
  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
  expect(close).not.toHaveBeenCalled();
  resolve(entry);
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
});
