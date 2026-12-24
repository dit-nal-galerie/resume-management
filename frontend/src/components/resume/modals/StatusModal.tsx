import React, { useEffect, useState } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

import { useTranslation } from 'react-i18next';
import { FormField, inputClasses, selectClasses } from '../../ui/FormField';
import SelectControl from '../../ui/SelectControl';
import { StatusModalProps } from '../ResumeEditModals.types';
import { useChangeResumeStatus } from '../../../features/resumes/hooks';
import { useStates } from '../../../features/dictionaries/hooks';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';
import { useStatusSelection } from './useStatusSelection';
import StatusConflictRecovery from '../StatusConflictRecovery';
import { useSubmitGuard } from '../useSubmitGuard';

interface StateOption {
  stateid: number;
  text: string;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  isOpen,
  onClose,
  resumeId,

  resumeTitle,
  currentStateId,
  onStatusChanged,
  onStaleStatus,
}) => {
  const { t } = useTranslation();
  const { mutateAsync: changeResumeStatus } = useChangeResumeStatus();
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [states, setStates] = useState<StateOption[]>([]);
  const [staleStatus, setStaleStatus] = useState(false);
  const { pending, begin, finish } = useSubmitGuard();
  const { baseline, selectedState, setSelectedState } = useStatusSelection(
    isOpen,
    resumeId,
    currentStateId
  );

  // NEW: States via React Query Hook
  const { data: statesData } = useStates();

  useEffect(() => {
    if (statesData) setStates(statesData);
  }, [statesData]);

  useEffect(() => {
    if (isOpen) {
      setSelectedDate(new Date());
      setStaleStatus(false);
    }
  }, [isOpen, resumeId]);

  const handleChangeStatus = async () => {
    if (staleStatus) return;
    if (!selectedDate) return alert(t('statusModal.selectDate'));
    if (!begin()) return;

    try {
      const formattedDate = selectedDate.toISOString().split('T')[0];

      // NEW: neue Signatur: Objekt
      await changeResumeStatus({
        resumeId,
        stateId: selectedState,
        expectedStateId: baseline,
        date: formattedDate,
      });
      onStatusChanged?.();
      onClose();
    } catch (err) {
      console.error('❌ Fehler beim Ändern des Status:', err);
      if (err instanceof Error && err.message === 'backend.error.conflict.statusChanged') {
        setStaleStatus(true);
        onStaleStatus?.();

        return;
      }
      alert(err instanceof Error ? t(err.message) : t('statusModal.unknownError'));
    } finally {
      finish();
    }
  };

  const isChangeEnabled = selectedState !== baseline;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!pending) onClose();
      }}
      title={resumeTitle}
      size="md"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleChangeStatus}
            disabled={!isChangeEnabled || staleStatus}
            loading={pending}
          >
            {pending ? t('common.saving') : t('statusModal.changeStatus')}
          </Button>
        </>
      }
    >
      {staleStatus && <StatusConflictRecovery />}
      {pending && <p role="status">{t('common.saving')}</p>}
      <fieldset disabled={pending} aria-busy={pending} className="w-full min-w-0 border-0 p-0">
        <FormField label={t('statusModal.newDate')} htmlFor="status-date">
          <DatePicker
            id="status-date"
            disabled={pending}
            withPortal
            selected={selectedDate}
            onChange={(date) => setSelectedDate(date)}
            className={inputClasses}
            dateFormat="dd.MM.yyyy"
          />
        </FormField>
        <FormField label={t('statusModal.newStatus')} htmlFor="status">
          <SelectControl
            id="status"
            name="status"
            value={selectedState}
            onChange={(e) => setSelectedState(Number(e.target.value))}
            className={selectClasses}
            aria-label={t('statusModal.newStatus')}
          >
            {states.map((s) => (
              <option key={s.stateid} value={s.stateid}>
                {t(s.text)}
              </option>
            ))}
          </SelectControl>
        </FormField>
      </fieldset>
    </Modal>
  );
};
