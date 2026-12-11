import React, { useState, useEffect } from 'react';

import { Anrede, Contact } from '../../../../interfaces';
import { useTranslation } from 'react-i18next';
import { FormField, inputClasses, selectClasses } from '../ui/FormField';
import SelectControl from '../ui/SelectControl';
import ButtonIcon from '../ui/ButtonIcon';
import Button from '../ui/Button';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { useAnrede } from '../../features/dictionaries/hooks';

type ContactFormModalProps = {
  isOpen: boolean;
  contact: Contact;
  onSave: (contact: Contact) => void;
  onClose: () => void;
};

const ContactFormModal: React.FC<ContactFormModalProps> = ({
  isOpen,
  contact,
  onSave,
  onClose,
}) => {
  const { t } = useTranslation();
  const [contactData, setContactData] = useState<Contact>(contact);
  const { data: anredenData, error: anredeError } = useAnrede();
  const anreden: Anrede[] = anredenData ?? [];

  useEffect(() => {
    if (anredeError) {
      console.error(t('common.error'), anredeError);
    }
  }, [anredeError, t]);

  useEffect(() => {
    if (isOpen) {
      setContactData(contact);
    }
  }, [isOpen, contact]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    setContactData((prev) => ({ ...prev, [name]: value }));
  };

  const handleClose = () => {
    setContactData(contact);
    onClose();
  };

  const handleSave = () => {
    onSave(contactData);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="relative w-full max-w-2xl rounded-lg bg-white p-6 shadow-lg">
        <h2 className="mb-4 text-xl font-semibold">{t('contact.edit')}</h2>
        <form className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <FormField label={t('contact.anrede')} htmlFor="anrede">
                <SelectControl
                  id="anrede"
                  name="anrede"
                  value={contactData.anrede ?? '0'}
                  onChange={(e) =>
                    setContactData((prev) => ({
                      ...prev,
                      anrede: e.target.value ? Number(e.target.value) : 0,
                    }))
                  }
                  className={selectClasses}
                  title={t('contact.anrede')}
                >
                  {anreden.map((a) => (
                    <option key={a.id} value={a.id}>
                      {t(a.text)}
                    </option>
                  ))}
                </SelectControl>
              </FormField>

              <FormField label={t('contact.title')} htmlFor="title">
                <input
                  id="title"
                  placeholder={t('contact.titlePlaceholder')}
                  type="text"
                  name="title"
                  value={contactData.title}
                  onChange={handleChange}
                  className={inputClasses}
                />
              </FormField>
              <FormField label={t('common.additionalName')} htmlFor="zusatzname">
                <input
                  id="zusatzname"
                  type="text"
                  name="zusatzname"
                  value={contactData.zusatzname}
                  onChange={handleChange}
                  className={inputClasses}
                  placeholder={t('contact.namePlaceholder')}
                  required
                />
              </FormField>
              <FormField label={t('common.vorname')} htmlFor="vorname">
                <input
                  id="vorname"
                  type="text"
                  name="vorname"
                  value={contactData.vorname}
                  onChange={handleChange}
                  className={inputClasses}
                  placeholder={t('contact.namePlaceholder')}
                  required
                />
              </FormField>

              <FormField label={t('common.name')} htmlFor="name">
                <input
                  id="name"
                  type="text"
                  name="name"
                  value={contactData.name}
                  onChange={handleChange}
                  className={inputClasses}
                  placeholder={t('contact.namePlaceholder')}
                  required
                />
              </FormField>
            </div>
            <div>
              <FormField label={t('contact.email')} htmlFor="email">
                <input
                  id="email"
                  type="email"
                  name="email"
                  value={contactData.email}
                  onChange={handleChange}
                  className={inputClasses}
                  placeholder={t('contact.email')}
                  required
                />
              </FormField>

              <FormField label={t('contact.phone')} htmlFor="phone">
                <input
                  id="phone"
                  type="tel"
                  name="phone"
                  value={contactData.phone}
                  onChange={handleChange}
                  className={inputClasses}
                  placeholder={t('contact.phonePlaceholder')}
                />
              </FormField>

              <FormField label={t('contact.mobile')} htmlFor="mobile">
                <input
                  id="mobile"
                  type="tel"
                  name="mobile"
                  value={contactData.mobile}
                  onChange={handleChange}
                  className={inputClasses}
                  placeholder={t('contact.mobilePlaceholder')}
                />
              </FormField>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={handleClose}>
              {t('common.cancel')}
            </Button>
            <Button type="button" onClick={handleSave} icon={<ButtonIcon icon={faCheck} />}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ContactFormModal;
