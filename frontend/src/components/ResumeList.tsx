import React, { useState, useEffect, useRef, useMemo } from 'react';

import { Resume } from '../../../interfaces';
import { useNavigate } from 'react-router-dom';

import { useTranslation } from 'react-i18next';
import { faEye, faTableColumns } from '@fortawesome/free-solid-svg-icons';
import { HistoryModal } from './resume/modals/HistoryModal';
import { StatusModal } from './resume/modals/StatusModal';
import { getResumesWithUsers } from '../shared/api/queries';
import { ApiError } from '../shared/api/apiRequest';
import ApiErrorAlert from './ui/ApiErrorAlert';
import Button from './ui/Button';
import SectionCard from './ui/SectionCard';
import ButtonIcon from './ui/ButtonIcon';

import { useStates } from '../features/dictionaries/hooks';
import MultiSelectStatusPopover from './common/MultiSelectStatusPopover';

type StatusItem = { stateid: number; text: string };

const ResumeList: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  // Daten
  const [resumes, setResumes] = useState<Resume[]>([]);

  // Modale
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedResume, setSelectedResume] = useState<Resume | null>(null);
  const [isModalStatusOpen, setIisModalStatusOpen] = useState(false);

  // Refresh
  const [refresh, setRefresh] = useState(false);

  // Dropdown state (bestehende Logik)
  const [menuOpen, setMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // const [menuPosition, setMenuPosition] = useState<{ top: number; left: number }>({
  //   top: 0,
  //   left: 0,
  // });
  // Status-Filter
  const { data: states = [] } = useStates();
  const [selectedStatusIds, setSelectedStatusIds] = useState<number[]>([]);

  // Resumes laden (ohne Backend-Filter)
  const [loadErrorKey, setLoadErrorKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    getResumesWithUsers()
      .then((data) => {
        if (!active) return;
        setResumes(data);
        setLoadErrorKey(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        // S-06: i18n-Key statt Rohtext, Anzeige via ApiErrorAlert
        setLoadErrorKey(err instanceof ApiError ? err.messageKey : 'api.error.server');
      });

    return () => {
      active = false;
    };
  }, [refresh]);

  // Client-seitige Filterung
  const displayResumes = useMemo(() => {
    if (!selectedStatusIds.length) return resumes;
    const setIds = new Set(selectedStatusIds);

    return resumes.filter((r) => (r.stateId ? setIds.has(r.stateId) : false));
  }, [resumes, selectedStatusIds]);

  // Menü-Handling (bestehend)
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (
        menuOpen &&
        menuRef.current &&
        buttonRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    if (menuOpen) {
      setTimeout(() => document.addEventListener('mousedown', handleClick), 0);

      return () => document.removeEventListener('mousedown', handleClick);
    }
  }, [menuOpen]);

  // const handleMenuOpen = () => {
  //   if (buttonRef.current) {
  //     const rect = buttonRef.current.getBoundingClientRect();
  //     setMenuPosition({ top: rect.bottom + window.scrollY, left: rect.left + window.scrollX });
  //   }
  //   setMenuOpen(true);
  // };

  useEffect(() => {
    const handleClick = () => {
      if (menuOpen) setMenuOpen(false);
    };

    if (menuOpen) {
      setTimeout(() => document.addEventListener('mousedown', handleClick), 0);

      return () => document.removeEventListener('mousedown', handleClick);
    }
  }, [menuOpen]);

  // Filter-UI events
  // const handleStatusChange: React.ChangeEventHandler<HTMLSelectElement> = (e) => {
  //   const values = Array.from(e.target.selectedOptions).map((opt) => Number(opt.value));
  //   setSelectedStatusIds(values);
  // };

  // Modals
  const openHistoryModal = (resume: Resume) => {
    setSelectedResume(resume);
    setIsModalOpen(true);
  };
  const closeHistoryModal = () => {
    setIsModalOpen(false);
    setSelectedResume(null);
  };
  const handleStatusChanged = () => {
    setResumes([]);
    setRefresh((prev) => !prev);
  };
  const handleStaleStatus = handleStatusChanged;
  const openStatusModal = (resume: Resume) => {
    setSelectedResume(resume);
    setIisModalStatusOpen(true);
  };

  return (
    <div className="w-full rounded-lg bg-white p-6 shadow-md">
      {/* Ladefehler der Liste (S-06): meldbar + Neustart */}
      {loadErrorKey && (
        <div className="mb-4">
          <ApiErrorAlert messageKey={loadErrorKey} onRetry={() => setRefresh((prev) => !prev)} />
        </div>
      )}

      {/* Filterleiste */}
      <div className="mb-4 flex flex-col items-start gap-3 md:flex-row md:items-end">
        <div className="w-full sm:max-w-xs">
          <MultiSelectStatusPopover
            label={t('common.status')}
            options={states as StatusItem[]}
            value={selectedStatusIds}
            onChange={setSelectedStatusIds}
            placeholder={t('resumeList.filterPlaceholder') /* z.B. „Alle Status“ */}
            searchPlaceholder={t('common.search')}
          />
        </div>
      </div>

      {/* Kartenliste */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        {displayResumes.map((resume) => (
          <SectionCard key={resume.resumeId} className="relative">
            <h3 className="text-lg font-semibold">{resume.position}</h3>
            <p className="text-gray-600">
              {t('resumeList.company')}: {resume.company?.name}
            </p>
            <p className="text-gray-600">
              {t('resumeList.recruiting')}: {resume.recrutingCompany?.name || ''}
            </p>
            <p className="text-gray-600">
              {t('common.status')}: {t(resume.stateText)}
            </p>
            <p className="text-sm text-gray-500">
              {t('resumeList.createdAt')}: {resume.created}
            </p>

            <div className="sticky bottom-0 mt-4 flex flex-wrap gap-2">
              <Button
                variant="primary"
                onClick={() => void navigate(`/resume/${resume.resumeId}`)}
                icon={<ButtonIcon icon={faEye} />}
              >
                {t('resumeList.viewEdit')}
              </Button>
              <Button variant="secondary" onClick={() => openStatusModal(resume)}>
                {t('resumeList.changeStatus')}
              </Button>
              {!!resume.resumeId && (
                <Button
                  variant="secondary"
                  onClick={() => openHistoryModal(resume)}
                  icon={<ButtonIcon icon={faTableColumns} />}
                >
                  {t('resumeList.history')}
                </Button>
              )}
            </div>
          </SectionCard>
        ))}
      </div>

      {/* HistoryModal */}
      {isModalOpen && selectedResume && (
        <HistoryModal
          isOpen={isModalOpen}
          onClose={closeHistoryModal}
          resumeId={selectedResume.resumeId}
          refId={0}
          resumeTitle={selectedResume.position || ''}
          currentStateId={selectedResume.stateId || 0}
          onStatusChanged={handleStatusChanged}
          onStaleStatus={handleStaleStatus}
        />
      )}

      {/* StatusModal */}
      {selectedResume && isModalStatusOpen && (
        <StatusModal
          isOpen={true}
          onClose={() => setIisModalStatusOpen(false)}
          resumeId={selectedResume.resumeId}
          refId={0}
          resumeTitle={selectedResume.position || ''}
          currentStateId={selectedResume.stateId || 0}
          onStatusChanged={handleStatusChanged}
          onStaleStatus={handleStaleStatus}
        />
      )}
    </div>
  );
};

export default ResumeList;
