// src/components/resume/ResumeEditForm.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';

import { Resume, Contact } from '../../../../interfaces';
import { FormField, inputClasses, selectClasses } from '../ui/FormField';
import SelectControl from '../ui/SelectControl';

import ContactSection from '../contact/ContactSection';
import ButtonIcon from '../ui/ButtonIcon';
import Button from '../ui/Button';
import SectionCard from '../ui/SectionCard';
import { faAnglesLeft, faCheck, faEye, faTableColumns } from '@fortawesome/free-solid-svg-icons';
import { CompanySection } from '../company';
import StatusConflictRecovery from './StatusConflictRecovery';

type StatusItem = { stateid: number; text: string };

type ModalSectionCompany = 'company' | 'recrutingCompany';
type ModalSectionContact = 'contactCompany' | 'contactRecrutingCompany';

type Props = {
  // Daten
  resume: Resume; // Form wird nur gerendert, wenn resume vorhanden ist
  statusList: StatusItem[];
  errorMessage?: string | null;
  staleStatus?: boolean;
  pending?: boolean;

  // Mutationen
  setResume: React.Dispatch<React.SetStateAction<Resume | null>>;

  // Company-Aktionen (öffnen/auswählen/entfernen – Modals rendert der Container)
  onOpenEditCompany: (section: ModalSectionCompany) => void;
  onOpenSelectCompany: (section: ModalSectionCompany) => void;
  onRemoveCompany: (section: ModalSectionCompany) => void;

  // Contact-Aktionen
  onOpenEditContact: (section: ModalSectionContact) => void;
  onOpenSelectContact: (section: ModalSectionContact) => void;
  onRemoveContact: (section: ModalSectionContact) => void;

  // Form-Aktionen
  onSave: () => void;
  onBack: () => void;
  onView: () => void;
  onOpenHistory?: () => void;
};

export default function ResumeEditForm({
  resume,
  statusList,
  errorMessage,
  staleStatus,
  pending,
  setResume,
  onOpenEditCompany,
  onOpenSelectCompany,
  onRemoveCompany,
  onOpenEditContact,
  onOpenSelectContact,
  onRemoveContact,
  onSave,
  onBack,
  onView,
  onOpenHistory,
}: Props) {
  const { t } = useTranslation();

  const update = (patch: Partial<Resume>) =>
    setResume((prev) => (prev ? { ...prev, ...patch } : prev));

  const recrutingCompanyId = resume.recrutingCompany?.companyId;
  const companyId = resume.company?.companyId;

  return (
    <div
      aria-busy={pending}
      className="mx-auto max-w-5xl rounded-lg bg-white px-3 py-6 shadow-md sm:px-6"
    >
      {pending && <p role="status">{t('common.saving')}</p>}
      <fieldset disabled={pending} className="w-full min-w-0 border-0 p-0">
        <SectionCard className="mx-auto max-w-3xl space-y-4 px-0">
          {/* Position */}
          <FormField label={t('resumeEdit.position')} htmlFor="position">
            <input
              type="text"
              id="position"
              className={inputClasses}
              value={resume.position}
              onChange={(e) => update({ position: e.target.value })}
              placeholder={t('resumeEdit.positionPlaceholder')}
            />
          </FormField>

          {/* Status */}
          <FormField label={t('common.status')} htmlFor="status">
            <SelectControl
              id="status"
              className={selectClasses}
              value={resume.stateId}
              onChange={(e) => update({ stateId: Number(e.target.value) })}
              aria-label={t('common.status')}
            >
              <option value="">{t('resumeEdit.statusSelect')}</option>
              {statusList.map((s) => (
                <option key={s.stateid} value={s.stateid}>
                  {t(s.text)}
                </option>
              ))}
            </SelectControl>
          </FormField>

          {/* Link */}
          <FormField label={t('resumeEdit.link')} htmlFor="link">
            <input
              type="url"
              id="link"
              className={inputClasses}
              value={resume.link}
              onChange={(e) => update({ link: e.target.value })}
              placeholder={t('resumeEdit.linkPlaceholder')}
            />
          </FormField>

          {/* Kommentar */}
          <FormField label={t('resumeEdit.comment')} htmlFor="comment">
            <textarea
              id="comment"
              rows={3}
              className={inputClasses}
              value={resume.comment}
              onChange={(e) => update({ comment: e.target.value })}
              placeholder={t('resumeEdit.commentPlaceholder')}
            />
          </FormField>

          {/* Erstellt am */}
          <FormField label={t('resumeEdit.created')} htmlFor="created">
            <input
              type="text"
              id="created"
              className={`${inputClasses} cursor-not-allowed bg-gray-100`}
              value={resume.created}
              readOnly
              title={t('resumeEdit.created')}
            />
          </FormField>

          {/* Recruiter-Firma */}
          <CompanySection
            title={t('resumeEdit.recruiter')}
            name={resume.recrutingCompany?.name || null}
            hasContact={!!resume.contactRecrutingCompany}
            onEdit={() => onOpenEditCompany('recrutingCompany')}
            onSelect={() => onOpenSelectCompany('recrutingCompany')}
            onRemove={() => onRemoveCompany('recrutingCompany')}
            onCreate={() => onOpenEditCompany('recrutingCompany')}
          />

          {/* Recruiter-Kontakt */}
          <ContactSection
            title={t('resumeEdit.recruiterContact')}
            contact={resume.contactRecrutingCompany as Contact | null}
            companyId={recrutingCompanyId}
            onEdit={() => onOpenEditContact('contactRecrutingCompany')}
            onSelect={() => onOpenSelectContact('contactRecrutingCompany')}
            onRemove={() => onRemoveContact('contactRecrutingCompany')}
            onCreate={() => onOpenEditContact('contactRecrutingCompany')}
          />

          {/* Unternehmen */}
          <CompanySection
            title={t('resumeEdit.company')}
            name={resume.company?.name || null}
            hasContact={!!resume.contactCompany}
            onEdit={() => onOpenEditCompany('company')}
            onSelect={() => onOpenSelectCompany('company')}
            onRemove={() => onRemoveCompany('company')}
            onCreate={() => onOpenEditCompany('company')}
          />

          {/* Unternehmens-Kontakt */}
          <ContactSection
            title={t('resumeEdit.companyContact')}
            contact={resume.contactCompany as Contact | null}
            companyId={companyId}
            onEdit={() => onOpenEditContact('contactCompany')}
            onSelect={() => onOpenSelectContact('contactCompany')}
            onRemove={() => onRemoveContact('contactCompany')}
            onCreate={() => onOpenEditContact('contactCompany')}
          />

          {errorMessage && (
            <div role="alert" className="text-danger-600 mb-4 font-medium">
              {errorMessage}
            </div>
          )}
          {staleStatus && <StatusConflictRecovery />}

          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              onClick={onSave}
              disabled={staleStatus}
              loading={pending}
              icon={<ButtonIcon icon={faCheck} />}
            >
              {pending ? t('common.saving') : t('common.save')}
            </Button>

            <Button
              variant="secondary"
              onClick={onBack}
              disabled={pending}
              icon={<ButtonIcon icon={faAnglesLeft} />}
            >
              {t('resumeEdit.backToList')}
            </Button>

            {process.env.NODE_ENV !== 'production' && (
              <Button variant="secondary" onClick={onView} icon={<ButtonIcon icon={faEye} />}>
                {t('common.view')}
              </Button>
            )}

            {resume.resumeId > 0 && onOpenHistory && (
              <Button
                variant="ghost"
                onClick={onOpenHistory}
                icon={<ButtonIcon icon={faTableColumns} />}
              >
                {t('resumeEdit.history')}
              </Button>
            )}
          </div>
        </SectionCard>
      </fieldset>
    </div>
  );
}
