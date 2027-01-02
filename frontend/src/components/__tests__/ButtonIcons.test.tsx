// src/components/__tests__/ButtonIcons.test.tsx
// H-01 (ADR-4): Die Hauptbuttons (Speichern, Neu, Loeschen) tragen zusaetzlich
// zum sichtbaren Label ein dekoratives Font-Awesome-Icon. Das Icon ist
// aria-hidden - der Accessible-Name des Buttons bleibt der i18n-Label-Text.

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

import PageHeader from '../ui/PageHeader';
import { PageId } from '../ui/PageId';
import ConsentBanner from '../common/ConsentBanner';
import ContactSection from '../contact/ContactSection';
import CompanySelection from '../company/CompanySelection';
import CompanyFormModal from '../company/CompanyFormModal';
import ChangeAccessData from '../profile/ChangeAccessData';
import Profile from '../profile/Profile';
import ResumeEditForm from '../resume/ResumeEditForm';
import { ConsentProvider } from '../../shared/consent/ConsentContext';
import i18n from 'utils/i18n/i18n';
import { Resume, Contact } from '../../../../interfaces';

// queries.ts nutzt import.meta (Vite) und kann von Jest nicht geparst werden.
jest.mock('../../shared/api/queries', () => ({
  __esModule: true,
  getUserProfile: jest.fn(),
  getProfilePhoto: jest.fn().mockResolvedValue(null),
  updateUserData: jest.fn().mockResolvedValue({}),
  updateAccessData: jest.fn(),
  getAnrede: jest.fn().mockResolvedValue([]),
  getTitles: jest
    .fn()
    .mockResolvedValue([{ id: 0, value: 'profile.title.none', position: 'prefix' }]),
  getStates: jest.fn().mockResolvedValue([]),
  getUserAnredeAndName: jest.fn().mockResolvedValue({ name: 'Demo', anredeText: '' }),
  logout: jest.fn().mockResolvedValue(undefined),
  getMeConsent: jest.fn().mockResolvedValue({ auth: false }),
  saveMeConsent: jest.fn().mockResolvedValue(null),
  withdrawMeConsent: jest.fn().mockResolvedValue(null),
}));

const { getUserProfile } = jest.requireMock('../../shared/api/queries') as Record<
  string,
  jest.Mock
>;

const renderWithProviders = (ui: React.ReactElement, route = '/') => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
};

const noop = () => undefined;

const resume: Resume = {
  resumeId: 1,
  ref: 0,
  position: 'Entwickler:in',
  stateId: 1,
  stateText: 'state.new',
  link: '',
  comment: '',
  company: null,
  recrutingCompany: null,
  created: '01.01.2026',
  contactCompany: null,
  contactRecrutingCompany: null,
};

describe('H-01: Font-Awesome-Icons auf den Hauptbuttons', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    window.localStorage.clear();
    getUserProfile.mockResolvedValue({
      loginid: 1,
      loginname: 'demo',
      name: 'Demo',
      email: 'demo@example.org',
      anrede: 1,
    });
  });

  it('Speichern (Profile) trägt fa-check und bleibt ein Submit-Button', async () => {
    renderWithProviders(<Profile />, '/profile');

    const saveButton = await screen.findByRole('button', { name: 'Speichern' });

    expect(saveButton.querySelector('.fa-check')).toHaveAttribute('aria-hidden', 'true');
    expect(saveButton).toHaveAttribute('type', 'submit');
  });

  it('Speichern und Zurück (ChangeAccessData) tragen fa-check und fa-angles-left', async () => {
    renderWithProviders(<ChangeAccessData />, '/changeaccess');

    const saveButton = await screen.findByRole('button', { name: 'Speichern' });
    const backButton = screen.getByRole('button', { name: 'Zurück' });

    expect(saveButton.querySelector('.fa-check')).toHaveAttribute('aria-hidden', 'true');
    expect(backButton.querySelector('.fa-angles-left')).toHaveAttribute('aria-hidden', 'true');
  });

  it('Firmenformular: Speichern mit Häkchen übernimmt die Firma per Tastatur', async () => {
    const user = userEvent.setup();
    const onSave = jest.fn();

    render(
      <CompanyFormModal
        isOpen
        initialData={{
          companyId: 1,
          name: 'ACME',
          city: 'Berlin',
          street: 'Hauptstraße',
          houseNumber: '10',
          postalCode: '10115',
          isRecruter: false,
          ref: null,
        }}
        onSave={onSave}
        onClose={noop}
      />
    );

    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'ACME GmbH');
    const save = screen.getByRole('button', { name: 'Speichern' });

    expect(save.querySelector('svg[data-icon="check"]')).toHaveAttribute('aria-hidden', 'true');
    save.focus();
    await user.keyboard('{Enter}');

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 1, name: 'ACME GmbH' })
    );
  });

  it('Bewerbungseditor: Speichern, Zurück, Ansehen und Historie tragen die passenden Icons', () => {
    renderWithProviders(
      <ResumeEditForm
        resume={resume}
        statusList={[]}
        setResume={noop as unknown as React.Dispatch<React.SetStateAction<Resume | null>>}
        onOpenEditCompany={noop}
        onOpenSelectCompany={noop}
        onRemoveCompany={noop}
        onOpenEditContact={noop}
        onOpenSelectContact={noop}
        onRemoveContact={noop}
        onSave={noop}
        onBack={noop}
        onView={noop}
        onOpenHistory={noop}
      />,
      '/resume/1'
    );

    for (const [name, icon] of [
      ['Speichern', 'check'],
      ['Zurück zur Liste', 'angles-left'],
      ['Ansehen', 'eye'],
      ['Historie', 'table-columns'],
    ]) {
      const button = screen.getByRole('button', { name });

      expect(button.querySelector(`svg[data-icon="${icon}"]`)).toHaveAttribute(
        'aria-hidden',
        'true'
      );
    }
  });

  it('Speichern (Consent-Einstellungen) traegt das fa-floppy-disk-Icon', () => {
    render(
      <ConsentProvider>
        <ConsentBanner />
      </ConsentProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: i18n.t('consent.settings') }));

    const saveButton = screen.getByRole('button', { name: i18n.t('consent.save') });

    expect(saveButton.querySelector('.fa-floppy-disk')).not.toBeNull();
  });

  it('Auswählen, Neu, Bearbeiten und Löschen (ContactSection) tragen die passenden Icons', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const onEdit = jest.fn();

    const { container } = renderWithProviders(
      <ContactSection
        title="Kontakt"
        contact={{ contactid: 5, name: 'Max' } as Contact}
        companyId={1}
        onEdit={onEdit}
        onSelect={onSelect}
        onCreate={noop}
        onRemove={noop}
      />
    );

    const selectButton = screen.getByRole('button', { name: 'Kontakt auswählen' });
    const createButton = screen.getByRole('button', { name: i18n.t('resumeEdit.newContact') });
    const editButton = screen.getByRole('button', { name: 'Bearbeiten' });
    const removeButton = screen.getByRole('button', { name: i18n.t('common.remove') });

    expect(selectButton.querySelector('.fa-magnifying-glass')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(createButton.querySelector('.fa-plus')).not.toBeNull();
    expect(editButton.querySelector('.fa-pencil')).toHaveAttribute('aria-hidden', 'true');
    expect(removeButton.querySelector('.fa-trash')).not.toBeNull();
    expect(selectButton.parentElement).toHaveClass('auto-cols-fr');
    for (const button of [selectButton, createButton, editButton, removeButton]) {
      expect(button).toHaveClass('min-w-11', '[overflow-wrap:anywhere]');
    }
    expect(container.querySelectorAll('.fa-plus').length).toBe(1);
    expect(container.querySelectorAll('.fa-trash').length).toBe(1);

    selectButton.focus();
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(1);
    editButton.focus();
    await user.keyboard(' ');
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('Auswählen, Neu, Bearbeiten und Löschen (CompanySelection) tragen die passenden Icons', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const onEdit = jest.fn();

    renderWithProviders(
      <CompanySelection
        title="Firma"
        name="ACME"
        hasContact={false}
        onEdit={onEdit}
        onSelect={onSelect}
        onCreate={noop}
        onRemove={noop}
      />
    );

    const selectButton = screen.getByRole('button', { name: 'Firma auswählen' });
    const createButton = screen.getByRole('button', { name: i18n.t('resumeEdit.newCompany') });
    const editButton = screen.getByRole('button', { name: 'Bearbeiten' });
    const removeButton = screen.getByRole('button', { name: i18n.t('common.remove') });

    expect(selectButton.querySelector('.fa-magnifying-glass')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(createButton.querySelector('.fa-plus')).not.toBeNull();
    expect(editButton.querySelector('.fa-pencil')).toHaveAttribute('aria-hidden', 'true');
    expect(removeButton.querySelector('.fa-trash')).not.toBeNull();

    selectButton.focus();
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(1);
    editButton.focus();
    await user.keyboard(' ');
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('Neu (PageHeader-Menue: Neue Bewerbung) traegt das fa-plus-Icon', async () => {
    renderWithProviders(<PageHeader pageTitle="Test" pageId={PageId.ResumeList} />);

    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: i18n.t('resumeList.menu') }));

    const newItem = await screen.findByRole('menuitem', { name: i18n.t('resumeList.newResume') });

    expect(newItem.querySelector('.fa-plus')).not.toBeNull();
  });
});
