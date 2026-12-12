import React from 'react';
import { useTranslation } from 'react-i18next';
import { faMagnifyingGlass, faPencil, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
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

const actionClassName =
  'flex-col !gap-1 !px-1 leading-tight [&>span:last-child]:max-w-full [&>span:last-child]:break-words sm:flex-row sm:!gap-2 sm:!px-2';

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
    <section className="mb-6 rounded-lg border border-gray-200 px-2 py-4 sm:px-4">
      <h3 className="mb-2 text-lg font-semibold text-gray-800">{title}</h3>

      {hasCompany && (
        <div className="mb-3 grid auto-cols-[minmax(0,1fr)] grid-flow-col gap-1 sm:gap-2">
          <Button
            type="button"
            variant="secondary"
            className={actionClassName}
            onClick={onSelect}
            icon={<ButtonIcon icon={faMagnifyingGlass} />}
          >
            <span>{t('resumeEdit.selectContact')}</span>
          </Button>

          <Button
            type="button"
            className={actionClassName}
            onClick={onCreate}
            icon={<ButtonIcon icon={faPlus} />}
          >
            <span>{t('resumeEdit.newContact')}</span>
          </Button>

          {hasContact && (
            <>
              <Button
                type="button"
                variant="secondary"
                className={actionClassName}
                onClick={onEdit}
                icon={<ButtonIcon icon={faPencil} />}
              >
                <span>{t('common.edit')}</span>
              </Button>
              <Button
                type="button"
                variant="danger"
                className={actionClassName}
                onClick={onRemove}
                icon={<ButtonIcon icon={faTrash} />}
              >
                <span>{t('common.remove')}</span>
              </Button>
            </>
          )}
        </div>
      )}

      <div className="break-words text-sm text-gray-700">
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
