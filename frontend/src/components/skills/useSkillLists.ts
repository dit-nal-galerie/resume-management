import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addSkillItems,
  createSkillList,
  deleteSkillItem,
  deleteSkillList,
  getSkillLevelPreferences,
  listSkillItems,
  listSkillLists,
  updateSkillItem,
  updateSkillList,
  updateSkillLevelPreference,
  type SkillCategory,
  type SkillItem,
  type SkillList,
} from '../../shared/api/queries';
import { ApiError } from '../../shared/api/apiRequest';
import { recheckSession, sessionGeneration } from '../../shared/auth/sessionChanges';

export type SkillListWithItems = SkillList & { items: SkillItem[] };
export type SkillListOperation =
  | { type: 'createList'; category: SkillCategory; title: string | null }
  | { type: 'updateList'; list: SkillList; title: string | null }
  | { type: 'deleteList'; id: number }
  | { type: 'addItems'; listId: number; names: string[] }
  | { type: 'updateItem'; item: SkillItem }
  | { type: 'setPreference'; category: SkillCategory; showLevel: boolean }
  | { type: 'deleteItem'; id: number };

export function useSkillLists(identity: number) {
  const client = useQueryClient();
  const queryKey = ['skill-lists', identity] as const;
  const guarded = async <T>(operation: () => Promise<T>): Promise<T> => {
    const generation = sessionGeneration();

    try {
      const result = await operation();

      if (generation !== sessionGeneration()) throw new Error('Stale session');

      return result;
    } catch (error) {
      if (error instanceof ApiError && error.messageKey === 'backend.error.auth.identityChanged') {
        recheckSession();
      }
      throw error;
    }
  };
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      guarded(async (): Promise<SkillListWithItems[]> => {
        const lists = await listSkillLists(identity, signal);

        return Promise.all(
          lists.map(async (list) => ({
            ...list,
            items: await listSkillItems(identity, list.id, signal),
          }))
        );
      }),
    retry: false,
  });
  const preferences = useQuery({
    queryKey: ['skill-level-preferences', identity],
    queryFn: ({ signal }) => guarded(() => getSkillLevelPreferences(identity, signal)),
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: (operation: SkillListOperation) =>
      guarded(async () => {
        switch (operation.type) {
          case 'setPreference':
            await updateSkillLevelPreference(identity, operation.category, operation.showLevel);
            break;
          case 'createList':
            await createSkillList(identity, {
              category: operation.category,
              title: operation.title,
            });
            break;
          case 'updateList':
            await updateSkillList(identity, operation.list.id, {
              category: operation.list.category,
              title: operation.title,
              displayOrder: operation.list.displayOrder,
            });
            break;
          case 'deleteList':
            await deleteSkillList(identity, operation.id);
            break;
          case 'addItems':
            await addSkillItems(
              identity,
              operation.listId,
              operation.names.map((name) => ({ name }))
            );
            break;
          case 'updateItem':
            await updateSkillItem(identity, operation.item.id, operation.item);
            break;
          case 'deleteItem':
            await deleteSkillItem(identity, operation.id);
            break;
        }
      }),
    onSuccess: async (_result, operation) => {
      if (operation.type === 'deleteItem') {
        const generation = sessionGeneration();

        await client.cancelQueries({ queryKey, exact: true });
        if (generation !== sessionGeneration()) return;
        client.setQueryData<SkillListWithItems[]>(queryKey, (lists) =>
          lists?.map((list) => ({
            ...list,
            items: list.items.filter((item) => item.id !== operation.id),
          }))
        );
      }
      await client.invalidateQueries({ queryKey });
      await client.invalidateQueries({ queryKey: ['skill-level-preferences', identity] });
    },
  });

  return { query, preferences, mutation };
}
