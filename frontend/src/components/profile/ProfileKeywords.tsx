import React, { useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleXmark } from '@fortawesome/free-regular-svg-icons';
import { faCheck, faEllipsisVertical, faPlus, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';
import { useProfileKeywords } from './useProfileKeywords';

export default function ProfileKeywords({
  initialKeywords,
  onBusyChange,
}: {
  initialKeywords: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { t } = useTranslation();
  const { keywords, busy, message, isError, inputError, clearError, run, move } =
    useProfileKeywords(initialKeywords, onBusyChange);
  const [adding, setAdding] = useState(false);
  const [input, setInput] = useState('');
  const [dragging, setDragging] = useState<number | null>(null);
  const drag = useRef<number | null>(null);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const parts = input
      .split(/[,\s]+/)
      .map((part) => part.trim())
      .filter(Boolean);

    if (await run([...keywords, ...(parts.length ? parts : [''])])) {
      setInput('');
      setAdding(false);
    }
  };

  return (
    <section className="min-w-0">
      <p id="keywords-help" className="my-2 text-sm">
        {t('profileKeywords.help')}
      </p>
      <p id="keywords-reorder-help" className="mt-2 text-sm">
        {t('profileKeywords.reorderHelp')}
      </p>
      <ul aria-label={t('profileKeywords.label')} className="mt-2 flex flex-wrap gap-2">
        {keywords.map((keyword, index) => (
          <li
            key={`${keyword}-${index}`}
            data-keyword-index={index}
            tabIndex={0}
            onClick={(event) => {
              if (!(event.target as HTMLElement).closest('button')) event.currentTarget.focus();
            }}
            className={`group flex min-w-0 max-w-full items-center rounded border border-gray-400 ${
              dragging === index ? 'dragging rotate-1 scale-95 opacity-70' : ''
            }`}
          >
            <button
              type="button"
              disabled={busy}
              className="pointer-events-none min-h-11 min-w-11 cursor-grab touch-none opacity-0 focus:pointer-events-auto focus:opacity-100 active:cursor-grabbing disabled:opacity-50 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100"
              aria-label={t('profileKeywords.reorder', { keyword })}
              aria-describedby="keywords-reorder-help"
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault();
                  move(index, index + (event.key === 'ArrowLeft' ? -1 : 1));
                }
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                drag.current = index;
                setDragging(index);
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerUp={(event) => {
                const target = document
                  .elementFromPoint(event.clientX, event.clientY)
                  ?.closest('[data-keyword-index]');
                const to = target?.getAttribute('data-keyword-index');

                if (drag.current !== null && to !== null && to !== undefined)
                  move(drag.current, Number(to));
                drag.current = null;
                setDragging(null);
              }}
              onPointerCancel={() => {
                drag.current = null;
                setDragging(null);
              }}
              onLostPointerCapture={() => {
                drag.current = null;
                setDragging(null);
              }}
            >
              <FontAwesomeIcon icon={faEllipsisVertical} aria-hidden="true" />
            </button>
            <span className="min-w-0 break-all text-sm">{keyword}</span>
            <button
              type="button"
              disabled={busy}
              aria-label={t('profileKeywords.delete', { keyword })}
              className="pointer-events-none min-h-11 min-w-11 opacity-0 focus:pointer-events-auto focus:opacity-100 disabled:opacity-50 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100"
              onClick={() => void run(keywords.filter((_, i) => i !== index))}
            >
              <FontAwesomeIcon icon={faCircleXmark} aria-hidden="true" />
            </button>
          </li>
        ))}
        {!adding && (
          <li>
            <button
              type="button"
              disabled={busy || keywords.length >= 20}
              aria-label={t('profileKeywords.openAdd')}
              onClick={() => {
                clearError();
                setAdding(true);
              }}
              className="min-h-11 min-w-11 rounded border border-gray-500 disabled:opacity-50"
            >
              <FontAwesomeIcon icon={faPlus} aria-hidden="true" />
            </button>
          </li>
        )}
      </ul>
      {adding && (
        <form onSubmit={(event) => void add(event)} className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="profile-keyword-input" className="block text-sm">
              {t('profileKeywords.newKeyword')}
            </label>
            <input
              id="profile-keyword-input"
              value={input}
              disabled={busy}
              aria-invalid={inputError || undefined}
              aria-describedby={inputError ? 'keywords-message' : 'keywords-help'}
              onChange={(event) => {
                setInput(event.target.value);
                clearError();
              }}
              className="min-h-11 w-full rounded border border-gray-400 px-2 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            aria-label={t('profileKeywords.add')}
            className="min-h-11 min-w-11 rounded border border-gray-500 disabled:opacity-50"
          >
            <FontAwesomeIcon icon={faCheck} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={busy}
            aria-label={t('profileKeywords.cancel')}
            onClick={() => {
              setAdding(false);
              setInput('');
              clearError();
            }}
            className="min-h-11 min-w-11 rounded border border-gray-500 disabled:opacity-50"
          >
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" />
          </button>
        </form>
      )}
      {busy && <p role="status">{t('profileKeywords.loading')}</p>}
      {message && (
        <p
          id="keywords-message"
          role={isError ? 'alert' : 'status'}
          className={isError ? 'error' : 'mt-2 text-sm'}
        >
          {t(message)}
        </p>
      )}
    </section>
  );
}
