import React from 'react';
import { useTranslation } from 'react-i18next';
import { faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import { Contact } from '../../../../interfaces/Contact';
import ButtonIcon from '../ui/ButtonIcon';
import Button from '../ui/Button';

type Props = {
  title: string;
  contact: Contact | null;
  companyId?: number;
  onEdit: () => void;
  onSelect: () => void;
  onCreate: () => void;
  onRemove: () => void;
};

export default function ContactSection({
  title,
  contact,
  companyId,
  onEdit,
  onSelect,
  onCreate,
  onRemove,
}: Props) {
  const { t } = useTranslation();
  const hasContact = !!contact?.contactid;
  const hasCompany = companyId !== undefined;

  return (
    <section className="mb-6 rounded-lg border border-gray-200 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-800">{title}</h3>

        <div className="flex flex-wrap gap-2">
          {hasCompany && (
            <>
              <Button type="button" variant="secondary" onClick={onSelect}>
                {t('resumeEdit.selectContact')}
              </Button>

              <Button type="button" variant="primary" onClick={onCreate}>
                <ButtonIcon icon={faPlus} />
                {t('resumeEdit.newContact')}
              </Button>

              {hasContact && (
                <>
                  <Button type="button" variant="secondary" onClick={onEdit}>
                    {t('common.edit')}
                  </Button>

                  <Button type="button" variant="danger" onClick={onRemove}>
                    <ButtonIcon icon={faTrash} />
                    {t('common.remove')}
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <div className="text-sm text-gray-700">
        {hasContact ? (
          <div>
            <div className="font-medium">
              {[contact?.vorname, contact?.name].filter(Boolean).join(' ') ||
                t('resumeEdit.contactWithoutName')}
            </div>
            {contact?.email ? <div className="text-gray-500">{contact.email}</div> : null}
          </div>
        ) : (
          <span className="text-gray-600">
            {hasCompany ? t('resumeEdit.noContactSelected') : t('resumeEdit.selectCompanyFirst')}
          </span>
        )}
      </div>
    </section>
  );
}
