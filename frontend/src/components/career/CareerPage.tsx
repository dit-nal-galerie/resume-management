import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CareerCategory,
  CareerEntry,
  CareerType,
  CareerValues,
  fields,
  careerErrors,
  entriesForCategory,
} from './careerData';
import { useCareer } from './useCareer';

const emptyValues = (): CareerValues => ({ start_date: '', end_date: null });
const control =
  'min-h-11 w-full min-w-0 rounded border border-gray-400 bg-white px-3 py-2 text-base text-gray-900';
const button =
  'min-h-11 rounded bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';

function CareerSection({ type, category }: { type: CareerType; category: CareerCategory }) {
  const { t } = useTranslation();
  const { query, mutation, error, clearError } = useCareer(type);
  const [values, setValues] = useState<CareerValues>(emptyValues);
  const [editing, setEditing] = useState<number | undefined>();
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const errors = invalid ? careerErrors(type, values) : {};
  const entries = query.data && entriesForCategory(query.data, category);
  const reset = () => {
    setOpen(false);
    setEditing(undefined);
    setValues(emptyValues());
    setInvalid(false);
    clearError();
  };
  const edit = (entry: CareerEntry) => {
    const next = emptyValues();

    fields[type].forEach((field) => {
      if (field === 'end_date') next.end_date = entry.end_date ?? null;
      else next[field] = entry[field] ?? '';
    });
    setValues(next);
    setEditing(entry.id);
    setInvalid(false);
    clearError();
    setOpen(true);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (Object.keys(careerErrors(type, values)).length) {
      setInvalid(true);

      return;
    }
    try {
      await mutation.mutateAsync({ values: { ...values, category }, id: editing });
      reset();
    } catch {
      /* shown below */
    }
  };

  return (
    <section
      aria-labelledby={`${category}-heading`}
      className="min-w-0 space-y-4 rounded-lg border p-4"
    >
      <h2 id={`${category}-heading`} className="text-xl font-semibold">
        {t(`career.categories.${category}`)}
      </h2>
      {query.isLoading && <p role="status">{t('career.loading')}</p>}
      {query.isError && (
        <div role="alert">
          <p>{t('career.loadError')}</p>
          <button className={button} onClick={() => void query.refetch()}>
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
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                className={button}
                disabled={mutation.isPending}
                onClick={() => edit(entry)}
                aria-label={`${t('career.edit')} ${entry.institution ?? entry.employer}`}
              >
                {t('career.edit')}
              </button>
              <button
                className={button}
                disabled={mutation.isPending}
                onClick={() => {
                  if (window.confirm(t('career.confirmDelete')))
                    void mutation
                      .mutateAsync({ deleteId: entry.id })
                      .then(() => {
                        if (editing === entry.id) reset();
                      })
                      .catch(() => undefined);
                }}
                aria-label={`${t('career.delete')} ${entry.institution ?? entry.employer}`}
              >
                {t('career.delete')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!open && (
        <button
          className={button}
          onClick={() => {
            clearError();
            setOpen(true);
          }}
        >
          {t('career.add')}
        </button>
      )}
      {open && (
        <form onSubmit={(event) => void submit(event)} noValidate className="space-y-3">
          <h3 className="text-lg font-semibold">
            {t(editing === undefined ? 'career.add' : 'career.edit')}
          </h3>
          {invalid && Object.keys(errors).length > 0 && <p role="alert">{t('career.invalid')}</p>}
          {fields[type].map((field) => (
            <div key={field}>
              <label htmlFor={`${category}-${field}`} className="mb-1 block font-medium">
                {t(`career.fields.${field}`)}
                {field !== 'end_date' && ' *'}
              </label>
              {field === 'responsibilities' ? (
                <textarea
                  id={`${category}-${field}`}
                  className={control}
                  required
                  aria-invalid={!!errors[field]}
                  aria-describedby={errors[field] ? `${category}-${field}-error` : undefined}
                  value={values[field] ?? ''}
                  onChange={(event) => setValues({ ...values, [field]: event.target.value })}
                />
              ) : (
                <input
                  id={`${category}-${field}`}
                  className={control}
                  type={field.endsWith('_date') ? 'date' : 'text'}
                  required={field !== 'end_date'}
                  aria-invalid={!!errors[field]}
                  aria-describedby={errors[field] ? `${category}-${field}-error` : undefined}
                  value={values[field] ?? ''}
                  onChange={(event) =>
                    setValues({
                      ...values,
                      [field]: event.target.value || (field === 'end_date' ? null : ''),
                    })
                  }
                />
              )}
              {errors[field] && (
                <p id={`${category}-${field}-error`} className="text-sm text-red-700">
                  {t(`career.validation.${errors[field]}`)}
                </p>
              )}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={mutation.isPending} type="submit">
              {t('career.save')}
            </button>
            <button className={button} disabled={mutation.isPending} type="button" onClick={reset}>
              {t('career.cancel')}
            </button>
          </div>
        </form>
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
