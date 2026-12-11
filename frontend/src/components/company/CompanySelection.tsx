import React from 'react';
import { useTranslation } from 'react-i18next';
import { faMagnifyingGlass, faPencil, faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import ButtonIcon from '../ui/ButtonIcon';
import Button from '../ui/Button';

type Props = {
  title: string;
  name: string | null;
  hasContact: boolean;
  onEdit: () => void;
  onSelect: () => void;
  onCreate: () => void;
  onRemove: () => void;
};

export default function CompanySection({
  title,
  name,
  hasContact,
  onEdit,
  onSelect,
  onCreate,
  onRemove,
}: Props) {
  const { t } = useTranslation();
  const hasCompany = !!name;

  return (
    <section className="mb-6 rounded-lg border border-gray-200 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onSelect}
            icon={<ButtonIcon icon={faMagnifyingGlass} />}
          >
            {t('resumeEdit.selectCompany')}
          </Button>

          <Button type="button" onClick={onCreate} icon={<ButtonIcon icon={faPlus} />}>
            {t('resumeEdit.newCompany')}
          </Button>

          {hasCompany && (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={onEdit}
                icon={<ButtonIcon icon={faPencil} />}
              >
                {t('common.edit')}
              </Button>

              {!hasContact && (
                <Button
                  type="button"
                  variant="danger"
                  onClick={onRemove}
                  icon={<ButtonIcon icon={faTrash} />}
                >
                  {t('common.remove')}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="text-sm text-gray-700">
        {hasCompany ? (
          <span>{name}</span>
        ) : (
          <span className="text-gray-600">{t('resumeEdit.noCompanySelected')}</span>
        )}
      </div>
    </section>
  );
}
