import React, { useEffect, useState } from 'react';

import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

import { useTranslation } from 'react-i18next';

import { FormField, inputClasses, selectClasses } from '../../ui/FormField';
import SelectControl from '../../ui/SelectControl';
import { StatusModalProps } from '../ResumeEditModals.types';
import { changeResumeStatus, getHistoryByResumeId } from '../../../shared/api/queries';
import { useStates } from '../../../features/dictionaries/hooks';
import Button from '../../ui/Button';
import { HistoryEntry } from '../../../../../interfaces';
import Modal from '../../ui/Modal';

interface StateOption {
  stateid: number;
  text: string;
}

export const HistoryModal: React.FC<StatusModalProps> = ({
  onClose,
  resumeId,
  refId,
  resumeTitle,
  currentStateId,
  onStatusChanged,
}) => {
  const { t } = useTranslation();
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [states, setStates] = useState<StateOption[]>([]);
  const [selectedState, setSelectedState] = useState<number>(currentStateId);

  // NEW: States via React Query Hook
  const { data: statesData } = useStates();

  useEffect(() => {
    if (statesData) setStates(statesData);
  }, [statesData]);

  // Reset Datum wenn Resume wechselt
  useEffect(() => {
    setSelectedDate(new Date());
  }, [resumeId]);

  // History laden (neue Signatur: Objekt mit resumeId/refId)
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const data = await getHistoryByResumeId({ resumeId, refId });

        setHistory(data);
      } catch (err) {
        console.error(t('resume.edit.saveError'), err);
      } finally {
        setLoading(false);
      }
    };

    // H-25 (ts:S9383): async IIFE bewusst "verschlucken" - fetchData() hat
    // bereits einen eigenen try/catch/finally und lehnt nicht.
    void fetchData();
  }, [resumeId, refId, t]);

  const isChangeEnabled = selectedState !== currentStateId;

  const handleChangeStatus = async () => {
    if (!selectedDate) return alert(t('validation.required'));

    try {
      const formattedDate = selectedDate.toISOString().split('T')[0]; // 'YYYY-MM-DD'

      // NEW: neue Signatur: ein Objekt
      await changeResumeStatus({ resumeId, stateId: selectedState, date: formattedDate });
      onStatusChanged?.();
      onClose();
    } catch (err) {
      console.error(t('resume.edit.saveError'), err);
      alert(err instanceof Error ? t(err.message) : t('common.error'));
    }
  };

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={resumeTitle}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {currentStateId > -1 && (
            <Button variant="primary" onClick={handleChangeStatus} disabled={!isChangeEnabled}>
              {t('resume.edit.title')}
            </Button>
          )}
        </>
      }
    >
      {loading ? (
        <p className="text-gray-500">{t('common.loading')}</p>
      ) : history.length === 0 ? (
        <p className="text-gray-500">{t('resume.history.noHistory')}</p>
      ) : (
        <table className="block w-full border-t md:table md:table-fixed">
          <thead className="hidden md:table-header-group">
            <tr>
              <th className="border-b py-2 text-left">{t('common.status')}</th>
              <th className="border-b py-2 text-left">{t('resume.history.date')}</th>
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {history.map((entry, index) => (
              <tr key={index} className="block border-b py-2 md:table-row md:border-0 md:py-0">
                <td className="block break-all py-1 md:table-cell md:py-2">
                  <span className="font-semibold md:hidden">{t('common.status')}: </span>
                  {t(entry.status)}
                </td>
                <td className="block break-words py-1 md:table-cell md:py-2">
                  <span className="font-semibold md:hidden">{t('resume.history.date')}: </span>
                  {new Date(entry.date).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {currentStateId > -1 && (
        <>
          <FormField label={t('resume.history.date')} htmlFor="history-date">
            <DatePicker
              id="history-date"
              withPortal
              selected={selectedDate}
              onChange={(date) => setSelectedDate(date)}
              className={inputClasses}
              dateFormat="dd.MM.yyyy"
            />
          </FormField>

          <FormField label={t('common.status')} htmlFor="status">
            <SelectControl
              id="status"
              name="status"
              value={selectedState}
              onChange={(e) => setSelectedState(Number(e.target.value))}
              className={selectClasses}
              aria-label={t('common.status')}
            >
              {states.map((s) => (
                <option key={s.stateid} value={s.stateid}>
                  {t(s.text)}
                </option>
              ))}
            </SelectControl>
          </FormField>
        </>
      )}
    </Modal>
  );
};
