import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, SESSION_UNAUTHORIZED_EVENT } from '../../shared/api/apiRequest';
import { recheckSession, sessionGeneration } from '../../shared/auth/sessionChanges';
import { previewType } from './previewTypes';
import {
  CareerFile,
  CareerFileType,
  deleteCareerFile,
  downloadCareerFile,
  listCareerFiles,
  reorderCareerFiles,
  uploadCareerFile,
} from '../../shared/api/queries';

export function useCareerFiles(
  type: CareerFileType,
  id: number,
  identity: number,
  sid?: string,
  generation?: number
) {
  const [files, setFiles] = useState<CareerFile[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<
    'error' | 'conflict' | 'fileTooLarge' | 'quotaExceeded' | 'invalidType' | null
  >(null);
  const active = useRef(true);
  const locked = useRef(false);
  const route = useRef({
    route: window.location.pathname + window.location.search,
    historyKey: window.history.state?.key,
  });
  const [unverified, setUnverified] = useState(false);
  const current = useCallback(
    () => active.current && (generation === undefined || generation === sessionGeneration()),
    [generation]
  );
  const handleSession = (e: unknown) => {
    if (
      e instanceof ApiError &&
      e.status === 409 &&
      (e.messageKey === 'backend.error.conflict.sessionChanged' ||
        e.messageKey === 'backend.error.auth.identityChanged')
    ) {
      window.dispatchEvent(
        new CustomEvent(SESSION_UNAUTHORIZED_EVENT, {
          detail: route.current,
        })
      );
      recheckSession();

      return true;
    }

    return e instanceof ApiError && e.status === 401;
  };
  const refresh = useCallback(async () => {
    if (!current()) throw new Error('Session changed');
    const result = sid
      ? await listCareerFiles(type, id, identity, sid)
      : await listCareerFiles(type, id, identity);

    if (!current()) throw new Error('Session changed');
    setFiles(result);
    setUnverified(false);
  }, [type, id, identity, sid, current]);

  useEffect(() => {
    active.current = true;
    setBusy(true);
    refresh()
      .catch((e: unknown) => {
        if (current()) {
          handleSession(e);
          setUnverified(true);
          setError('error');
        }
      })
      .finally(() => {
        if (active.current) setBusy(false);
      });

    return () => {
      active.current = false;
    };
  }, [refresh, current]);

  const run = async (action: () => Promise<void>, reload = true) => {
    if (locked.current || !current()) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      if (reload) await refresh();
    } catch (e) {
      if (current()) {
        setUnverified(true);
        if (handleSession(e)) return;
        if (e instanceof ApiError && e.messageKey === 'backend.error.validation.fileTooLarge')
          setError('fileTooLarge');
        else if (e instanceof ApiError && e.messageKey === 'backend.error.validation.quotaExceeded')
          setError('quotaExceeded');
        else if (
          e instanceof ApiError &&
          e.messageKey === 'backend.error.validation.invalidFileType'
        )
          setError('invalidType');
        else setError(e instanceof ApiError && e.status === 409 ? 'conflict' : 'error');
        try {
          await refresh();
        } catch {
          // Keep mutations disabled until a fresh snapshot can be obtained.
        }
      }
    } finally {
      locked.current = false;
      if (active.current) setBusy(false);
    }
  };
  const upload = (selected: File[]) =>
    run(async () => {
      if (selected.some((file) => !previewType(file.type)))
        throw new ApiError(400, 'backend.error.validation.invalidFileType');
      if (selected.some((file) => file.size > 5 * 1024 * 1024))
        throw new ApiError(413, 'backend.error.validation.fileTooLarge');
      for (const file of selected) {
        if (!current()) throw new Error('Session changed');
        if (sid) await uploadCareerFile(type, id, file, identity, sid);
        else await uploadCareerFile(type, id, file, identity);
      }
    });
  const remove = (fileId: number) => {
    if (!unverified) void run(() => deleteCareerFile(type, id, fileId, identity, files, sid));
  };
  const move = (from: number, to: number) => {
    if (
      unverified ||
      from < 0 ||
      from >= files.length ||
      to < 0 ||
      to >= files.length ||
      from === to
    )
      return;
    const next = [...files];

    next.splice(to, 0, ...next.splice(from, 1));
    void run(() =>
      sid
        ? reorderCareerFiles(type, id, next, identity, sid)
        : reorderCareerFiles(type, id, next, identity)
    );
  };
  const download = (file: CareerFile) =>
    run(async () => {
      const blob = sid
        ? await downloadCareerFile(type, id, file.id, identity, sid)
        : await downloadCareerFile(type, id, file.id, identity);

      if (!current()) return;
      const url = URL.createObjectURL(blob);

      try {
        const link = document.createElement('a');

        link.href = url;
        link.download = file.name.replace(/[/\\]/g, '_');
        link.click();
      } finally {
        URL.revokeObjectURL(url);
      }
    }, false);

  return {
    files,
    busy,
    unverified,
    error,
    upload,
    remove,
    move,
    download,
    retry: () => run(async () => undefined),
  };
}
