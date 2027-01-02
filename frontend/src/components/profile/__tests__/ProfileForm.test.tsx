import React from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import ProfileForm from '../ProfileForm';

import i18n from 'utils/i18n/i18n';
import { User } from '../../../../../interfaces';

const defaultUser: User = {
  loginname: '',
  name: '',
  email: '',
  anrede: 1,
  city: '',
  street: '',
  houseNumber: '',
  postalCode: '',
};

const anredeOptions = [
  { id: 1, text: 'db.salutation.mr' },
  { id: 2, text: 'db.salutation.mrs' },
  { id: 3, text: 'db.salutation.diverse' },
];

describe('ProfileForm', () => {
  it('translates dictionary keys and emits the numeric title ID', async () => {
    const onChange = jest.fn();
    const options = [
      { id: 0, value: 'profile.title.none', position: 'prefix' as const },
      { id: 3, value: 'profile.title.doctor', position: 'prefix' as const },
      { id: 10, value: 'profile.title.msc', position: 'suffix' as const },
    ];

    await i18n.changeLanguage('de');
    const view = render(
      <ProfileForm
        formData={{ ...defaultUser, title: 10 }}
        anredeOptions={anredeOptions}
        titleOptions={options}
        onChange={onChange}
      />
    );
    const select = screen.getByLabelText('Titel') as HTMLSelectElement;

    expect(select.value).toBe('10');
    expect(select.options[0].textContent).toBe('Kein Titel');
    expect(select.options[1].textContent).toBe('Dr.');
    fireEvent.change(select, { target: { value: '3' } });
    expect(onChange).toHaveBeenCalledWith('title', 3);
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(screen.getByLabelText('Title')).toHaveTextContent('No title');
    view.unmount();
    await i18n.changeLanguage('de');
  });
  it('ruft onChange beim Tippen auf', () => {
    const onChange = jest.fn();

    render(
      <ProfileForm formData={defaultUser} anredeOptions={anredeOptions} onChange={onChange} />
    );

    const nameInput = screen.getByLabelText(/name/i);

    fireEvent.change(nameInput, { target: { value: 'Max Mustermann' } });
    expect(onChange).toHaveBeenCalledWith('name', 'Max Mustermann');

    const emailInput = screen.getByLabelText(/e-?mail/i);

    fireEvent.change(emailInput, { target: { value: 'max@example.com' } });
    expect(onChange).toHaveBeenCalledWith('email', 'max@example.com');
  });

  // Regression: Im Anrede-Feld darf der Validierungstext ("Pflichtfeld" /
  // "Required field") nicht als ausgewählte Option erscheinen - weder als
  // angezeigter Wert noch als Wert im Payload.
  it('zeigt im leeren Anrede-Feld den neutralen Platzhalter statt "Pflichtfeld"', () => {
    const onChange = jest.fn();

    render(
      <ProfileForm
        formData={{ ...defaultUser, anrede: 0 }}
        anredeOptions={anredeOptions}
        onChange={onChange}
      />
    );

    const select = screen.getByLabelText(/anrede|salutation/i) as HTMLSelectElement;

    expect(select.value).toBe('');
    expect(select.selectedOptions[0].textContent).toBe(i18n.t('common.selectPlaceholder'));
    // Keine Option darf den Validierungstext tragen - auch nicht ausgeblendet
    const optionTexts = Array.from(select.options).map((option) => option.textContent);

    expect(optionTexts).not.toContain(i18n.t('common.required'));

    // Der Leerzustand steht nicht zur Auswahl: disabled + hidden
    const placeholder = Array.from(select.options).find((option) => option.value === '');

    expect(placeholder?.disabled).toBe(true);
    expect(placeholder?.hidden).toBe(true);

    // Leere Auswahl wird als Zahl 0 gemeldet, nie als Text
    fireEvent.change(select, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith('anrede', 0);
  });

  it('verwendet den Platzhalter, wenn anrede aus der API fehlt', () => {
    const onChange = jest.fn();
    const partialUser = { ...defaultUser, anrede: undefined as unknown as number };

    render(
      <ProfileForm formData={partialUser} anredeOptions={anredeOptions} onChange={onChange} />
    );

    const select = screen.getByLabelText(/anrede|salutation/i) as HTMLSelectElement;

    expect(select.value).toBe('');
    expect(select.selectedOptions[0].textContent).toBe(i18n.t('common.selectPlaceholder'));
  });

  it('behält eine gewählte Anrede als Wert bei', () => {
    const onChange = jest.fn();

    render(
      <ProfileForm formData={defaultUser} anredeOptions={anredeOptions} onChange={onChange} />
    );

    const select = screen.getByLabelText(/anrede|salutation/i) as HTMLSelectElement;

    expect(select.value).toBe('1');

    fireEvent.change(select, { target: { value: '2' } });
    expect(onChange).toHaveBeenCalledWith('anrede', 2);
  });
});
