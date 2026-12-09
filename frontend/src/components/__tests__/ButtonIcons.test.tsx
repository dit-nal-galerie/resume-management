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
  updateUserData: jest.fn().mockResolvedValue({}),
  updateAccessData: jest.fn(),
  getAnrede: jest.fn().mockResolvedValue([]),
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

  it('Speichern (Profile) traegt das fa-floppy-disk-Icon und behaelt das Label', async () => {
    const { container } = renderWithProviders(<Profile />, '/profile');

    const saveButton = await screen.findByRole('button', { name: i18n.t('common.save') });

    expect(saveButton.querySelector('.fa-floppy-disk')).not.toBeNull();
    // Icon dekorativ: kein eigener Accessible-Name
    expect(saveButton.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(saveButton.textContent).toContain(i18n.t('common.save'));
    expect(container.querySelector('.fa-floppy-disk')).not.toBeNull();
  });

  it('Speichern (ChangeAccessData) traegt das fa-floppy-disk-Icon', async () => {
    renderWithProviders(<ChangeAccessData />, '/changeaccess');

    const saveButton = await screen.findByRole('button', { name: i18n.t('common.save') });

    expect(saveButton.querySelector('.fa-floppy-disk')).not.toBeNull();
  });

  it('Speichern (ResumeEditForm) traegt das fa-floppy-disk-Icon', () => {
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
      />,
      '/resume/1'
    );

    const saveButton = screen.getByRole('button', { name: i18n.t('common.save') });

    expect(saveButton.querySelector('.fa-floppy-disk')).not.toBeNull();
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

  it('Neu + Loeschen (ContactSection) tragen fa-plus/fa-trash', () => {
    const { container } = renderWithProviders(
      <ContactSection
        title="Kontakt"
        contact={{ contactid: 5, name: 'Max' } as Contact}
        companyId={1}
        onEdit={noop}
        onSelect={noop}
        onCreate={noop}
        onRemove={noop}
      />
    );

    const createButton = screen.getByRole('button', { name: i18n.t('resumeEdit.newContact') });
    const removeButton = screen.getByRole('button', { name: i18n.t('common.remove') });

    expect(createButton.querySelector('.fa-plus')).not.toBeNull();
    expect(removeButton.querySelector('.fa-trash')).not.toBeNull();
    expect(container.querySelectorAll('.fa-plus').length).toBe(1);
    expect(container.querySelectorAll('.fa-trash').length).toBe(1);
  });

  it('Neu + Loeschen (CompanySelection) tragen fa-plus/fa-trash', () => {
    renderWithProviders(
      <CompanySelection
        title="Firma"
        name="ACME"
        hasContact={false}
        onEdit={noop}
        onSelect={noop}
        onCreate={noop}
        onRemove={noop}
      />
    );

    const createButton = screen.getByRole('button', { name: i18n.t('resumeEdit.newCompany') });
    const removeButton = screen.getByRole('button', { name: i18n.t('common.remove') });

    expect(createButton.querySelector('.fa-plus')).not.toBeNull();
    expect(removeButton.querySelector('.fa-trash')).not.toBeNull();
  });

  it('Neu (PageHeader-Menue: Neue Bewerbung) traegt das fa-plus-Icon', async () => {
    renderWithProviders(<PageHeader pageTitle="Test" pageId={PageId.ResumeList} />);

    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: i18n.t('resumeList.menu') }));

    const newItem = await screen.findByRole('menuitem', { name: i18n.t('resumeList.newResume') });

    expect(newItem.querySelector('.fa-plus')).not.toBeNull();
  });
});
