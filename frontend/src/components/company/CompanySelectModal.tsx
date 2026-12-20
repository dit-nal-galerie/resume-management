// components/CompanySelectModal.tsx
import React from 'react';

import { Company } from '../../../../interfaces';
import Modal from '../ui/Modal';
import { useTranslation } from 'react-i18next';

interface CompanySelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  companies: Company[];
  onSelect: (comp: Company) => void;
}

const CompanySelectModal: React.FC<CompanySelectModalProps> = ({
  isOpen,
  onClose,
  companies,
  onSelect,
}) => {
  const { t } = useTranslation();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('company.select.title')}>
      <ul className="space-y-2">
        {companies.map((c) => (
          <li
            key={c.companyId}
            className="flex flex-wrap items-center justify-between gap-2 border-b p-2"
          >
            <span className="min-w-0 break-all">
              {c.name} ({c.city})
            </span>
            <button
              className="text-primary-600 min-h-11 hover:underline"
              onClick={() => onSelect(c)}
            >
              {t('company.select.choose')}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
};

export default CompanySelectModal;
