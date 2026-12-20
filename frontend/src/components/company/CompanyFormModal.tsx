import React, { useState, useEffect } from 'react';
import { Company } from '../../../../interfaces/Company';
import { FormField, inputClasses } from '../ui/FormField';
import ButtonIcon from '../ui/ButtonIcon';
import Button from '../ui/Button';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';

interface CompanyFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData: Company;
  onSave: (data: Company) => void;
}

const CompanyFormModal: React.FC<CompanyFormModalProps> = ({
  isOpen,
  onClose,
  initialData,
  onSave,
}) => {
  const { t } = useTranslation();
  const [form, setForm] = useState<Company>(initialData);

  useEffect(() => {
    setForm(initialData);
  }, [initialData]);

  const handleChange = (field: keyof Company, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={
        initialData.companyId
          ? t('company.form.title') + ' ' + t('common.edit')
          : t('company.select.new')
      }
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={() => onSave(form)} icon={<ButtonIcon icon={faCheck} />}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('common.name')} htmlFor="company-name">
            <input
              id="company-name"
              type="text"
              className={inputClasses}
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder={t('common.name')}
            />
          </FormField>

          <FormField label={t('company.form.city')} htmlFor="company-city">
            <input
              id="company-city"
              type="text"
              className={inputClasses}
              value={form.city}
              onChange={(e) => handleChange('city', e.target.value)}
              placeholder={t('company.form.city')}
            />
          </FormField>

          <FormField label={t('company.form.street')} htmlFor="company-street">
            <input
              id="company-street"
              type="text"
              className={inputClasses}
              value={form.street}
              onChange={(e) => handleChange('street', e.target.value)}
              placeholder={t('company.form.street')}
            />
          </FormField>

          <FormField label={t('company.form.houseNumber')} htmlFor="company-houseNumber">
            <input
              id="company-houseNumber"
              type="text"
              className={inputClasses}
              value={form.houseNumber}
              onChange={(e) => handleChange('houseNumber', e.target.value)}
              placeholder={t('company.form.houseNumber')}
            />
          </FormField>

          <div className="sm:col-span-2">
            <FormField label={t('company.form.postalCode')} htmlFor="company-postalCode">
              <input
                id="company-postalCode"
                type="text"
                className={inputClasses}
                value={form.postalCode}
                onChange={(e) => handleChange('postalCode', e.target.value)}
                placeholder={t('company.form.postalCode')}
              />
            </FormField>
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default CompanyFormModal;
