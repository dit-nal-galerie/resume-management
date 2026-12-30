import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CareerCategory, CareerEntry, CareerType, entriesForCategory, fields } from './careerData';
import { useCareer } from './useCareer';
import CareerEntryFiles from './CareerEntryFiles';
import CareerEditor from './CareerEditor';
import ButtonIcon from '../ui/ButtonIcon';
import { faPlus, faPenToSquare, faTrashCan } from '@fortawesome/free-solid-svg-icons';

const button =
  'min-h-11 rounded bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

function CareerSection({ type, category }: { type: CareerType; category: CareerCategory }) {
  const { t } = useTranslation();
  const { query, mutation, error } = useCareer(type);
  const [editor, setEditor] = useState<{ entry?: CareerEntry }>();
  const [version, setVersion] = useState(0);
  const entries = query.data && entriesForCategory(query.data, category);
  const closeEditor = () => {
    setEditor(undefined);
    setVersion((n) => n + 1);
    void query.refetch();
  };

  return (
    <section
      aria-labelledby={`${category}-heading`}
      className="min-w-0 space-y-4 rounded-lg border p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={`${category}-heading`} className="min-w-0 break-words text-xl font-semibold">
          {t(`career.categories.${category}`)}
        </h2>
        <button
          type="button"
          className={`${button} min-w-11`}
          disabled={mutation.isPending}
          onClick={() => setEditor({})}
          aria-label={`${t('career.add')} ${t(`career.categories.${category}`)}`}
        >
          <ButtonIcon icon={faPlus} />
        </button>
      </div>
      {query.isLoading && <p role="status">{t('career.loading')}</p>}
      {query.isError && (
        <div role="alert">
          <p>{t('career.loadError')}</p>
          <button type="button" className={button} onClick={() => void query.refetch()}>
            {t('career.retry')}
          </button>
        </div>
      )}
      {error && <p role="alert">{t('career.saveError')}</p>}
      {query.isSuccess && entries?.length === 0 && <p>{t('career.empty')}</p>}
      <ul className="space-y-3">
        {entries?.map((entry) => (
          <li key={entry.id} className="min-w-0 rounded border p-3">
            <div className="space-y-1 break-words">
              {fields[type].map((field) => (
                <p key={field}>
                  <strong>{t(`career.fields.${field}`)}: </strong>
                  {entry[field] || '—'}
                </p>
              ))}
            </div>
            <CareerEntryFiles key={`${entry.id}-${version}`} type={type} id={entry.id} />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={`${button} min-w-11`}
                disabled={mutation.isPending}
                onClick={() => setEditor({ entry })}
                aria-label={`${t('career.edit')} ${entry.institution ?? entry.employer}`}
              >
                <ButtonIcon icon={faPenToSquare} />
              </button>
              <button
                type="button"
                className={`${button} min-w-11`}
                disabled={mutation.isPending}
                onClick={() => setEditor({})}
                aria-label={`${t('career.add')} ${entry.institution ?? entry.employer}`}
              >
                <ButtonIcon icon={faPlus} />
              </button>
              <button
                type="button"
                className={`${button} min-w-11`}
                disabled={mutation.isPending}
                onClick={() => {
                  if (window.confirm(t('career.confirmDelete')))
                    void mutation.mutateAsync({ deleteId: entry.id }).catch(() => undefined);
                }}
                aria-label={`${t('career.delete')} ${entry.institution ?? entry.employer}`}
              >
                <ButtonIcon icon={faTrashCan} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {editor && (
        <CareerEditor type={type} category={category} entry={editor.entry} onClose={closeEditor} />
      )}
    </section>
  );
}

export default function CareerPage() {
  return (
    <div className="min-w-0 space-y-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <CareerSection type="education" category="Schule" />
        <CareerSection type="education" category="Studium" />
        <CareerSection type="experience" category="Arbeit" />
        <CareerSection type="education" category="Weiterbildung" />
      </div>
    </div>
  );
}
