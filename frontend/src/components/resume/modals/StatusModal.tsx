import React, { useEffect, useState } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

import { useTranslation } from 'react-i18next';
import { FormField, inputClasses, selectClasses } from '../../ui/FormField';
import SelectControl from '../../ui/SelectControl';
import { StatusModalProps } from '../ResumeEditModals.types';
import { changeResumeStatus } from '../../../shared/api/queries';
import { useStates } from '../../../features/dictionaries/hooks';
import Button from '../../ui/Button';
import Modal from '../../ui/Modal';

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
}) => {
  const { t } = useTranslation();
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [states, setStates] = useState<StateOption[]>([]);
  const [selectedState, setSelectedState] = useState<number>(currentStateId);

  // NEW: States via React Query Hook
  const { data: statesData } = useStates();

  useEffect(() => {
    if (statesData) setStates(statesData);
    setSelectedDate(new Date());
  }, [resumeId, statesData]);

  const handleChangeStatus = async () => {
    if (!selectedDate) return alert(t('statusModal.selectDate'));

    try {
      const formattedDate = selectedDate.toISOString().split('T')[0];

      // NEW: neue Signatur: Objekt
      await changeResumeStatus({ resumeId, stateId: selectedState, date: formattedDate });
      onStatusChanged?.();
      onClose();
    } catch (err) {
      console.error('❌ Fehler beim Ändern des Status:', err);
      alert(err instanceof Error ? t(err.message) : t('statusModal.unknownError'));
    }
  };

  const isChangeEnabled = selectedState !== currentStateId;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={resumeTitle}
      size="md"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleChangeStatus}
            disabled={!isChangeEnabled}
          >
            {t('statusModal.changeStatus')}
          </Button>
        </>
      }
    >
      <FormField label={t('statusModal.newDate')} htmlFor="status-date">
        <DatePicker
          id="status-date"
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
    </Modal>
  );
};
