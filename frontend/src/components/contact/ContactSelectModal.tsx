import React from 'react';
import { Contact } from '../../../../interfaces/Contact';

import Modal from '../ui/Modal';
import { useTranslation } from 'react-i18next';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  contacts: Contact[];
  onSelect: (c: Contact) => void;
};

const ContactSelectModal: React.FC<Props> = ({ isOpen, onClose, contacts, onSelect }) => {
  const { t } = useTranslation();

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg" title={t('resumeEdit.selectContact')}>
      <ul>
        {contacts.map((c) => (
          <li key={c.contactid} className="rounded-md hover:bg-gray-100">
            <button
              type="button"
              className="min-h-11 w-full break-all p-2 text-left"
              onClick={() => onSelect(c)}
              title={c.email || ''}
            >
              {(c.vorname ? c.vorname + ' ' : '') + (c.name || t('resumeEdit.contactWithoutName'))}
            </button>
          </li>
        ))}
        {contacts.length === 0 && <li className="p-2 text-gray-500">{t('contact.noContacts')}</li>}
      </ul>
    </Modal>
  );
};

export default ContactSelectModal;
