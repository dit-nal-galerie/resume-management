import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSessionIdentity } from '../../shared/auth/sessionIdentity';
import { useSkillLists } from './useSkillLists';

const categories = ['professional', 'technical', 'soft', 'languages', 'other'] as const;
const languageLevels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Muttersprache'];
const generalLevels = ['basic', 'intermediate', 'advanced', 'expert'];
const control =
  'min-h-11 w-full min-w-0 rounded border border-gray-400 bg-white px-3 py-2 text-base';
const button =
  'min-h-11 rounded border border-blue-700 px-3 py-2 text-sm text-blue-800 focus-visible:outline focus-visible:outline-2';

function SkillsContent({ identity }: { identity: number }) {
  const { t } = useTranslation();
  const { query, preferences, mutation } = useSkillLists(identity);
  const error = mutation.error || query.error || preferences.error;
  const perform = async (operation: Parameters<typeof mutation.mutateAsync>[0]) => {
    try {
      await mutation.mutateAsync(operation);

      return true;
    } catch {
      return false;
    }
  };

  return (
    <div className="min-w-0 space-y-4 p-3 sm:p-5">
      {(query.isLoading || preferences.isLoading) && <p role="status">{t('skills.loading')}</p>}
      {error && (
        <p role="alert" className="break-words text-red-700">
          {t('skillLists.error')}
        </p>
      )}
      {query.isError && (
        <button className={button} onClick={() => void query.refetch()}>
          {t('skills.retry')}
        </button>
      )}
      {preferences.isError && (
        <button className={button} onClick={() => void preferences.refetch()}>
          {t('skills.retry')}
        </button>
      )}
      {query.isSuccess &&
        preferences.isSuccess &&
        categories.map((category) => (
          <section
            key={category}
            className="min-w-0 rounded-lg border p-3 sm:p-4"
            aria-labelledby={`category-${category}`}
          >
            <h2 id={`category-${category}`} className="text-lg font-semibold">
              {t(`skillLists.categories.${category}`)}
            </h2>
            {category !== 'other' && (
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={preferences.data[category]}
                  disabled={mutation.isPending}
                  onChange={(event) =>
                    void perform({
                      type: 'setPreference',
                      category,
                      showLevel: event.target.checked,
                    })
                  }
                />
                {t('skillLists.showLevel')}
              </label>
            )}
            <div className="space-y-3">
              {query.data
                .filter((list) => list.category === category)
                .map((list) => (
                  <ListCard
                    key={list.id}
                    list={list}
                    showLevel={preferences.data[category]}
                    busy={mutation.isPending}
                    perform={perform}
                  />
                ))}
            </div>
            <button
              type="button"
              className={`${button} mt-3`}
              disabled={mutation.isPending}
              onClick={() => void perform({ type: 'createList', category, title: null })}
            >
              {t('skillLists.addList')}
            </button>
          </section>
        ))}
    </div>
  );
}

type Data = NonNullable<ReturnType<typeof useSkillLists>['query']['data']>;
type List = Data[number];
type Operation = Parameters<ReturnType<typeof useSkillLists>['mutation']['mutateAsync']>[0];
type Perform = (operation: Operation) => Promise<boolean>;

function ListCard({
  list,
  showLevel,
  busy,
  perform,
}: {
  list: List;
  showLevel: boolean;
  busy: boolean;
  perform: Perform;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(list.title ?? '');
  const [names, setNames] = useState('');
  const [invalid, setInvalid] = useState(false);
  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = names
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);

    if (
      !parsed.length ||
      parsed.length > 100 ||
      parsed.some((name) => Array.from(name).length > 100)
    ) {
      setInvalid(true);

      return;
    }
    setInvalid(false);
    if (await perform({ type: 'addItems', listId: list.id, names: parsed })) setNames('');
  };

  return (
    <div className="mt-3 min-w-0 rounded border bg-white p-3">
      <form
        className="flex min-w-0 flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void perform({ type: 'updateList', list, title: title.trim() || null });
        }}
      >
        {list.category === 'technical' && (
          <>
            <label className="min-w-0 flex-1 basis-40">
              {t('skillLists.listTitle')}
              <input
                className={control}
                maxLength={255}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <button type="submit" className={button} disabled={busy}>
              {t('skillLists.saveTitle')}
            </button>
          </>
        )}
        <button
          type="button"
          className={button}
          disabled={busy}
          onClick={() => {
            if (window.confirm(t('skillLists.confirmDeleteList')))
              void perform({ type: 'deleteList', id: list.id });
          }}
        >
          {t('skillLists.deleteList')}
        </button>
      </form>
      <ul className="my-3 space-y-2">
        {list.items.map((item) => (
          <ItemEditor
            key={item.id}
            item={item}
            category={list.category}
            showLevel={showLevel}
            busy={busy}
            perform={perform}
          />
        ))}
      </ul>
      <form
        onSubmit={(event) => void add(event)}
        className="flex min-w-0 flex-wrap items-end gap-2"
      >
        <label className="min-w-0 flex-1 basis-48">
          {t('skillLists.names')}
          <input
            className={control}
            value={names}
            onChange={(event) => setNames(event.target.value)}
            aria-invalid={invalid}
            aria-describedby={invalid ? `names-error-${list.id}` : undefined}
          />
        </label>
        <button type="submit" className={button} disabled={busy}>
          {t('skillLists.addSkills')}
        </button>
        {invalid && (
          <p id={`names-error-${list.id}`} role="alert" className="w-full text-red-700">
            {t('skillLists.invalidNames')}
          </p>
        )}
      </form>
    </div>
  );
}

function ItemEditor({
  item,
  category,
  showLevel,
  busy,
  perform,
}: {
  item: List['items'][number];
  category: List['category'];
  showLevel: boolean;
  busy: boolean;
  perform: Perform;
}) {
  const { t } = useTranslation();
  const [level, setLevel] = useState(item.level ?? '');
  const levels = category === 'languages' ? languageLevels : generalLevels;
  const index =
    level === 'native' && category === 'languages'
      ? levels.indexOf('Muttersprache') + 1
      : levels.indexOf(level) + 1;
  const levelText = !level
    ? t('skillLists.noLevel')
    : level === 'native' || level === 'Muttersprache'
      ? t('skillLists.native')
      : category === 'languages' || !levels.includes(level)
        ? level
        : t(`skillLists.levels.${level}`);

  return (
    <li className="min-w-0 rounded-lg bg-gray-100 p-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-all rounded-full bg-white px-3 py-1 font-medium">
          {item.name}
        </span>
        <button
          type="button"
          className={button}
          disabled={busy}
          aria-label={t('skillLists.deleteItemLabel', { name: item.name })}
          onClick={() => {
            if (window.confirm(t('skillLists.confirmDeleteItem', { name: item.name })))
              void perform({ type: 'deleteItem', id: item.id });
          }}
        >
          {t('skillLists.deleteItem')}
        </button>
      </div>
      {category !== 'other' && (
        <div className="mt-2 flex min-w-0 flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-44">
            {t('skillLists.levelFor', { name: item.name })}
            <input
              type="range"
              className="block min-h-11 w-full"
              disabled={busy || !showLevel}
              min={0}
              max={levels.length}
              step={1}
              value={index}
              aria-valuetext={levelText}
              onChange={(event) => setLevel(levels[Number(event.target.value) - 1] ?? '')}
            />
            <span aria-hidden="true" className="block break-words">
              {levelText}
            </span>
          </label>
          <button
            type="button"
            className={button}
            disabled={busy || !showLevel}
            onClick={() =>
              void perform({ type: 'updateItem', item: { ...item, level: level || null } })
            }
          >
            {t('skillLists.saveItem')}
          </button>
        </div>
      )}
    </li>
  );
}

export default function SkillsPage() {
  const identity = useSessionIdentity();

  return identity === undefined ? null : <SkillsContent key={identity} identity={identity} />;
}
