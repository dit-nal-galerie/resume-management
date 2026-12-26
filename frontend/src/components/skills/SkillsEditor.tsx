import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/apiRequest';
import { useSessionIdentity } from '../../shared/auth/sessionIdentity';
import { useSkills } from './useSkills';

function Editor({ identity }: { identity: number }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const { query, mutation } = useSkills(identity);
  const error = mutation.error || query.error;
  const errorKey = error instanceof ApiError ? error.messageKey : 'api.error.server';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || mutation.isPending) return;
    try {
      await mutation.mutateAsync({ name: name.trim() });
      setName('');
    } catch {
      // Mutation error is rendered below.
    }
  };

  return (
    <section aria-labelledby="skills-title" className="mt-6 min-w-0 rounded-xl border p-4 sm:p-6">
      <h2 id="skills-title" className="text-xl font-semibold">
        {t('skills.title')}
      </h2>
      {query.isLoading && <p role="status">{t('skills.loading')}</p>}
      {error && (
        <p role="alert" className="my-2 break-words text-red-700">
          {t(errorKey)}
        </p>
      )}
      {query.isError && (
        <button type="button" className="min-h-11 underline" onClick={() => void query.refetch()}>
          {t('skills.retry')}
        </button>
      )}
      {query.isSuccess && query.data.length === 0 && <p>{t('skills.empty')}</p>}
      {query.isSuccess && (
        <ul className="my-3 flex flex-wrap gap-2">
          {query.data.map((skill) => (
            <li
              key={skill.id}
              className="flex max-w-full items-center rounded-full bg-gray-100 pl-4"
            >
              <span className="min-w-0 break-all">{skill.skillName}</span>
              <button
                type="button"
                aria-label={t('skills.remove', { name: skill.skillName })}
                className="min-h-11 min-w-11 rounded-full focus-visible:outline focus-visible:outline-2"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ id: skill.id })}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-40">
          <label htmlFor="skill-name" className="block">
            {t('skills.name')}
          </label>
          <input
            id="skill-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              mutation.reset();
            }}
            className="min-h-11 w-full rounded border border-gray-500 px-3"
          />
        </div>
        <button
          type="submit"
          disabled={!name.trim() || mutation.isPending || !query.isSuccess}
          className="min-h-11 rounded bg-blue-700 px-4 text-white disabled:opacity-50"
        >
          {t('skills.add')}
        </button>
      </form>
    </section>
  );
}

export default function SkillsEditor() {
  const identity = useSessionIdentity();

  return identity === undefined ? null : <Editor key={identity} identity={identity} />;
}
