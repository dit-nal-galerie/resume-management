import React, { useEffect, useState } from 'react';

import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

import { useTranslation } from 'react-i18next';

import { FormField, inputClasses, selectClasses } from '../../ui/FormField';
import SelectControl from '../../ui/SelectControl';
import { StatusModalProps } from '../ResumeEditModals.types';
import { getHistoryByResumeId } from '../../../shared/api/queries';
import { useChangeResumeStatus } from '../../../features/resumes/hooks';
import { useStates } from '../../../features/dictionaries/hooks';
import Button from '../../ui/Button';
import { HistoryEntry } from '../../../../../interfaces';
import Modal from '../../ui/Modal';
import { useStatusSelection } from './useStatusSelection';
import StatusConflictRecovery from '../StatusConflictRecovery';
import { useSubmitGuard } from '../useSubmitGuard';

interface StateOption {
  stateid: number;
  text: string;
}

export const HistoryModal: React.FC<StatusModalProps> = ({
  isOpen,
  onClose,
  resumeId,
  refId,
  resumeTitle,
  currentStateId,
  onStatusChanged,
  onStaleStatus,
}) => {
  const { t } = useTranslation();
  const { mutateAsync: changeResumeStatus } = useChangeResumeStatus();
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [savedStatus, setSavedStatus] = useState<number | null>(null);
  const historyRequest = React.useRef(0);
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

  // Reset Datum wenn Resume wechselt
  useEffect(() => {
    if (isOpen) {
      setSelectedDate(new Date());
      setStaleStatus(false);
      setSavedStatus(null);
    }
  }, [isOpen, resumeId]);

  const fetchData = React.useCallback(async () => {
    const requestId = ++historyRequest.current;

    try {
      setLoading(true);
      setHistoryError(false);
      setHistory([]);
      const data = await getHistoryByResumeId({ resumeId, refId });

      if (requestId === historyRequest.current) setHistory(data);
    } catch (err) {
      if (requestId === historyRequest.current) {
        console.error(t('resume.edit.saveError'), err);
        setHistoryError(true);
      }
    } finally {
      if (requestId === historyRequest.current) setLoading(false);
    }
  }, [resumeId, refId, t]);

  useEffect(() => {
    // H-25 (ts:S9383): async IIFE bewusst "verschlucken" - fetchData() hat
    // bereits einen eigenen try/catch/finally und lehnt nicht.
    void fetchData();

    return () => {
      historyRequest.current += 1;
    };
  }, [fetchData]);

  const isChangeEnabled = selectedState !== baseline;

  const handleChangeStatus = async () => {
    if (staleStatus || savedStatus !== null) return;
    if (!selectedDate) return alert(t('validation.required'));
    if (!begin()) return;

    try {
      const formattedDate = selectedDate.toISOString().split('T')[0]; // 'YYYY-MM-DD'

      // NEW: neue Signatur: ein Objekt
      const result = await changeResumeStatus({
        resumeId,
        stateId: selectedState,
        expectedStateId: baseline,
        date: formattedDate,
      });

      setSavedStatus(result.stateId);
      onStatusChanged?.();
      await fetchData();
    } catch (err) {
      console.error(t('resume.edit.saveError'), err);
      if (err instanceof Error && err.message === 'backend.error.conflict.statusChanged') {
        setStaleStatus(true);
        onStaleStatus?.();
        void fetchData();

        return;
      }
      alert(err instanceof Error ? t(err.message) : t('common.error'));
    } finally {
      finish();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!pending) onClose();
      }}
      title={resumeTitle}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t('common.cancel')}
          </Button>
          {baseline > -1 && savedStatus === null && (
            <Button
              variant="primary"
              onClick={handleChangeStatus}
              disabled={!isChangeEnabled || staleStatus}
              loading={pending}
            >
              {pending ? t('common.saving') : t('resume.edit.title')}
            </Button>
          )}
        </>
      }
    >
      {staleStatus && <StatusConflictRecovery />}
      {pending && savedStatus === null && <p role="status">{t('common.saving')}</p>}
      {savedStatus !== null && (
        <p role="status">
          {t('common.status')}:{' '}
          {t(states.find((state) => state.stateid === savedStatus)?.text ?? '')}
        </p>
      )}
      {loading ? (
        <p className="text-gray-500">{t('common.loading')}</p>
      ) : historyError ? (
        <div role="alert">
          <p>{t('api.error.history_fetch_failed')}</p>
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => void fetchData()}
          >
            {t('errorBoundary.retry')}
          </Button>
        </div>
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
      {baseline > -1 && savedStatus === null && (
        <fieldset disabled={pending} aria-busy={pending} className="w-full min-w-0 border-0 p-0">
          <FormField label={t('resume.history.date')} htmlFor="history-date">
            <DatePicker
              id="history-date"
              disabled={pending}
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
        </fieldset>
      )}
    </Modal>
  );
};
