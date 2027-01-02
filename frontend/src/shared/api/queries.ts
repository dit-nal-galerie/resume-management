// src/shared/api/queries.ts
// Präzise Typen für alle Endpunkte, passend zu deinen Komponenten.
//
// S-06: Transport läuft ausschließlich über apiRequest (fetch, Cookies,
// Fehlermodell) – Fehler sind ApiError mit HTTP-Status + i18n-Key, nie
// Rohtext. Export-Signaturen bleiben unverändert.

import { Resume, HistoryEntry, Contact, User, Company } from '../../../../interfaces';
import { ApiError, apiRequest } from './apiRequest';

// ENV (Basis-URL lebt im Transport, hier weiterhin als Export verfügbar)
export { API_URL } from './env';

export interface ApiResponse {
  success: boolean;
  message?: string;
  error?: string;
}

export type CareerFileType = 'education' | 'experience';
export type CareerFile = {
  id: number;
  name: string;
  mime: string;
  size: number;
  displayOrder: number;
  revision: number;
};

const careerFilesPath = (type: CareerFileType, id: number) => `/me/${type}/${id}/files`;

export async function listCareerFiles(
  type: CareerFileType,
  id: number,
  identity: number,
  sid?: string
): Promise<CareerFile[]> {
  const result = await apiRequest<{ files: CareerFile[] }>(careerFilesPath(type, id), {
    headers: {
      'X-Expected-Login-Id': String(identity),
      ...(sid ? { 'X-Expected-Session-Id': sid } : {}),
    },
  });

  return result.files;
}

export async function uploadCareerFile(
  type: CareerFileType,
  id: number,
  file: File,
  identity: number,
  sid?: string
): Promise<CareerFile> {
  const body = new FormData();

  body.append('file', file);
  const result = await apiRequest<{ file: CareerFile }>(careerFilesPath(type, id), {
    method: 'POST',
    body,
    headers: {
      'X-Expected-Login-Id': String(identity),
      ...(sid ? { 'X-Expected-Session-Id': sid } : {}),
    },
  });

  return result.file;
}

export async function reorderCareerFiles(
  type: CareerFileType,
  id: number,
  files: CareerFile[],
  identity: number,
  sid?: string
): Promise<void> {
  await apiRequest(careerFilesPath(type, id), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Expected-Login-Id': String(identity),
      ...(sid ? { 'X-Expected-Session-Id': sid } : {}),
    },
    body: JSON.stringify({ files: files.map(({ id, revision }) => ({ id, revision })) }),
  });
}

export async function deleteCareerFile(
  type: CareerFileType,
  id: number,
  fileId: number,
  identity: number,
  snapshot?: CareerFile[],
  sid?: string
): Promise<void> {
  await apiRequest(`${careerFilesPath(type, id)}/${fileId}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'X-Expected-Login-Id': String(identity),
      ...(sid ? { 'X-Expected-Session-Id': sid } : {}),
    },
    ...(snapshot
      ? { body: JSON.stringify({ files: snapshot.map(({ id, revision }) => ({ id, revision })) }) }
      : {}),
  });
}

export async function downloadCareerFile(
  type: CareerFileType,
  id: number,
  fileId: number,
  identity: number,
  sid?: string
): Promise<Blob> {
  return apiRequest(`${careerFilesPath(type, id)}/${fileId}`, {
    responseType: 'blob',
    headers: {
      'X-Expected-Login-Id': String(identity),
      ...(sid ? { 'X-Expected-Session-Id': sid } : {}),
    },
  });
}

// ==================== Users ====================
export async function login(payload: {
  loginname: string;
  password: string;
}): Promise<User | null> {
  // Bei Fehler wirft apiRequest den Server-Key (z. B. backend.error.auth.wrongPassword).
  await apiRequest('/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    fallbackKey: 'api.error.login_failed',
  });

  // Bei Erfolg setzt Server Cookie + gibt {name: "..."} zurück.
  // => Danach vollständiges Profil nachladen:
  return getUserProfile();
}

export async function logout(): Promise<void> {
  await apiRequest('/logout', { method: 'POST' });
}

export type Skill = { id: number; skillName: string; level: number; displayOrder: number };

export async function listSkills(identity: number, signal?: AbortSignal): Promise<Skill[]> {
  const result = await apiRequest<{ success: true; skills: Skill[] }>('/me/skills', {
    headers: { 'X-Expected-Login-Id': String(identity) },
    signal,
  });

  return result.skills;
}

export async function addSkill(identity: number, skillName: string): Promise<Skill> {
  const result = await apiRequest<{ success: true; skill: Skill }>('/me/skills', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Expected-Login-Id': String(identity) },
    body: JSON.stringify({ skillName }),
  });

  return result.skill;
}

export async function deleteSkill(identity: number, id: number): Promise<void> {
  await apiRequest(`/me/skills/${id}`, {
    method: 'DELETE',
    headers: { 'X-Expected-Login-Id': String(identity) },
  });
}

export type SkillCategory = 'professional' | 'technical' | 'soft' | 'languages' | 'other';
export type SkillLevelPreferences = Record<SkillCategory, boolean>;
export type SkillList = {
  id: number;
  category: SkillCategory;
  title: string | null;
  displayOrder: number;
};
export type SkillItem = {
  id: number;
  listId: number;
  name: string;
  level: string | null;
  showLevel: boolean;
  displayOrder: number;
};
export type SkillListInput = Pick<SkillList, 'category'> &
  Partial<Pick<SkillList, 'title' | 'displayOrder'>>;
export type SkillItemInput = Pick<SkillItem, 'name'> &
  Partial<Pick<SkillItem, 'level' | 'showLevel' | 'displayOrder'>>;

const skillIdentityHeaders = (identity: number) => ({
  'X-Expected-Login-Id': String(identity),
});
const skillJsonHeaders = (identity: number) => ({
  ...skillIdentityHeaders(identity),
  'Content-Type': 'application/json',
});

export async function getSkillLevelPreferences(
  identity: number,
  signal?: AbortSignal
): Promise<SkillLevelPreferences> {
  const result = await apiRequest<{ success: true; preferences: SkillLevelPreferences }>(
    '/me/skill-level-preferences',
    {
      headers: skillIdentityHeaders(identity),
      signal,
    }
  );

  return result.preferences;
}

export async function updateSkillLevelPreference(
  identity: number,
  category: SkillCategory,
  showLevel: boolean
): Promise<void> {
  await apiRequest('/me/skill-level-preferences', {
    method: 'PUT',
    headers: skillJsonHeaders(identity),
    body: JSON.stringify({ category, showLevel }),
  });
}

export async function listSkillLists(identity: number, signal?: AbortSignal): Promise<SkillList[]> {
  const result = await apiRequest<{ success: true; lists: SkillList[] }>('/me/skill-lists', {
    headers: skillIdentityHeaders(identity),
    signal,
  });

  return result.lists;
}

export async function createSkillList(identity: number, list: SkillListInput): Promise<SkillList> {
  const result = await apiRequest<{ success: true; list: SkillList }>('/me/skill-lists', {
    method: 'POST',
    headers: skillJsonHeaders(identity),
    body: JSON.stringify(list),
  });

  return result.list;
}

export async function updateSkillList(
  identity: number,
  id: number,
  list: SkillListInput
): Promise<void> {
  await apiRequest(`/me/skill-lists/${id}`, {
    method: 'PUT',
    headers: skillJsonHeaders(identity),
    body: JSON.stringify(list),
  });
}

export async function deleteSkillList(identity: number, id: number): Promise<void> {
  await apiRequest(`/me/skill-lists/${id}`, {
    method: 'DELETE',
    headers: skillIdentityHeaders(identity),
  });
}

export async function listSkillItems(
  identity: number,
  listId: number,
  signal?: AbortSignal
): Promise<SkillItem[]> {
  const result = await apiRequest<{ success: true; items: SkillItem[] }>(
    `/me/skill-lists/${listId}/items`,
    { headers: skillIdentityHeaders(identity), signal }
  );

  return result.items;
}

export async function addSkillItems(
  identity: number,
  listId: number,
  items: SkillItemInput[]
): Promise<SkillItem[]> {
  const result = await apiRequest<{ success: true; items: SkillItem[] }>(
    `/me/skill-lists/${listId}/items/batch`,
    {
      method: 'POST',
      headers: skillJsonHeaders(identity),
      body: JSON.stringify({ items }),
    }
  );

  return result.items;
}

export async function updateSkillItem(
  identity: number,
  id: number,
  item: SkillItemInput
): Promise<void> {
  await apiRequest(`/me/skill-items/${id}`, {
    method: 'PUT',
    headers: skillJsonHeaders(identity),
    body: JSON.stringify(item),
  });
}

export async function deleteSkillItem(identity: number, id: number): Promise<void> {
  await apiRequest(`/me/skill-items/${id}`, {
    method: 'DELETE',
    headers: skillIdentityHeaders(identity),
  });
}

export async function getUserProfile(): Promise<User> {
  return apiRequest<User>('/me', {
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.user_fetch_failed',
  });
}

export async function generateProfileKeywords(): Promise<string[]> {
  const result = await apiRequest<{ success: true; keywords: string[] }>('/me/generate-keywords', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });

  return readProfileKeywords(result);
}

function readProfileKeywords(result: { success: true; keywords: string[] }): string[] {
  if (
    !result ||
    result.success !== true ||
    !Array.isArray(result.keywords) ||
    !result.keywords.every((keyword) => typeof keyword === 'string')
  ) {
    throw new ApiError(200, 'api.error.server');
  }

  return result.keywords;
}

export async function saveProfileKeywords(keywords: string[]): Promise<string[]> {
  const result = await apiRequest<{ success: true; keywords: string[] }>('/me/keywords', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keywords }),
  });

  return readProfileKeywords(result);
}

export async function getProfilePhoto(): Promise<Blob | null> {
  try {
    return await apiRequest<Blob>('/me/photo', { responseType: 'blob' });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function uploadProfilePhoto(file: File): Promise<void> {
  const body = new FormData();

  body.append('file', file);
  await apiRequest('/me/photo', { method: 'POST', body });
}

export async function deleteProfilePhoto(): Promise<void> {
  await apiRequest('/me/photo', { method: 'DELETE' });
}

export async function updateUserData(user: User): Promise<User> {
  return apiRequest<User>('/createOrUpdateUser', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(user),
    fallbackKey: 'api.error.user_update_failed',
  });
}

export async function requestPasswordReset(email: string, loginname: string): Promise<ApiResponse> {
  return apiRequest<ApiResponse>('/request-password-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, loginname }),
    fallbackKey: 'api.error.password_reset_request_failed',
  });
}

export async function resetPassword(payload: {
  token: string;
  password: string;
}): Promise<ApiResponse> {
  return apiRequest<ApiResponse>('/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    fallbackKey: 'api.error.password_reset_failed',
  });
}

export async function validateToken(token: string): Promise<ApiResponse> {
  return apiRequest<ApiResponse>(`/validate-token?token=${encodeURIComponent(token)}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.token_invalid',
  });
}

export interface UpdateAccessDataResponse {
  success?: boolean;
  message?: string;
  user?: User; // viele Stellen erwarten response.user → optional typisieren
}

export async function updateAccessData(payload: Partial<User>): Promise<UpdateAccessDataResponse> {
  // Vertrag für ChangeAccessData: nie werfen, immer {success, message} liefern.
  try {
    return await apiRequest<UpdateAccessDataResponse>('/changeAccessData', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      fallbackKey: 'api.error.access_save_failed',
    });
  } catch (e: unknown) {
    const message = e instanceof ApiError ? e.messageKey : 'api.error.server';

    return { success: false, message };
  }
}

export type UserAnredeName = {
  name: string;
  anredeText: string | null;
  titleKey?: string | null;
  titlePosition?: 'prefix' | 'suffix' | null;
};

export async function getUserAnredeAndName(): Promise<UserAnredeName> {
  // Alte Route laut Projekt: '/meanrede'
  return apiRequest<UserAnredeName>('/meanrede', {
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.user_fetch_failed',
  });
}

// ==================== Dictionaries ====================

export type StateDto = { stateid: number; text: string };
export type AnredeDto = { id: number; key?: string; text: string };
export type TitleDto = { id: number; value: string; position: 'prefix' | 'suffix' };

export async function getTitles(): Promise<TitleDto[]> {
  return apiRequest<TitleDto[]>('/me/titles', {
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.server',
  });
}

export async function getStates(): Promise<StateDto[]> {
  return apiRequest<StateDto[]>('/getStates', {
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.server',
  });
}

export async function getAnrede(): Promise<AnredeDto[]> {
  return apiRequest<AnredeDto[]>('/getAnrede', {
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.server',
  });
}

// ==================== Resumes ====================

export async function getResumesWithUsers(): Promise<Resume[]> {
  return apiRequest<Resume[]>('/getResumesWithUsers', {
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.resume_fetch_failed',
  });
}

export async function getResumeById(params: { resumeId: number; refId: number }): Promise<Resume> {
  const { resumeId, refId } = params;

  const options = { headers: { 'Content-Type': 'application/json' } };

  try {
    return await apiRequest<Resume>(`/resume/${resumeId}?ref=${refId}`, options);
  } catch (error) {
    // Only the explicit router 404 permits trying the controller's other route.
    // A resource 404 (including an ownership denial) must never be retried.
    if (
      !(error instanceof ApiError) ||
      error.status !== 404 ||
      error.messageKey !== 'backend.error.notFound.route'
    ) {
      throw error;
    }

    return apiRequest<Resume>(`/getResumeById/${resumeId}?refId=${refId}`, options);
  }
}

export type ResumeUpsertPayload = Resume & { expectedStateId?: number };
export type ResumeUpsertResponse = ApiResponse & { resumeId: number; stateId: number };

export async function updateOrCreateResume(
  payload: ResumeUpsertPayload
): Promise<ResumeUpsertResponse> {
  return apiRequest<ResumeUpsertResponse>('/updateOrCreateResume', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    fallbackKey: 'api.error.resume_save_failed',
  });
}

export async function getHistoryByResumeId(params: {
  resumeId: number;
  refId: number;
}): Promise<HistoryEntry[]> {
  const { resumeId, refId } = params;

  const tries: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }> = [
    { method: 'GET', path: `/resume/${resumeId}/history?ref=${refId}` },
    { method: 'GET', path: `/getHistoryByResumeId?resumeId=${resumeId}&refId=${refId}` },
    { method: 'POST', path: '/getHistoryByResumeId', body: { resumeId, refId } },
  ];

  for (const attempt of tries) {
    try {
      return await apiRequest<HistoryEntry[]>(attempt.path, {
        method: attempt.method,
        headers: { 'Content-Type': 'application/json' },
        body: attempt.method === 'POST' ? JSON.stringify(attempt.body) : undefined,
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('getHistoryByResumeId network error for', attempt.path, e);
      continue;
    }
  }

  throw new ApiError(0, 'api.error.history_fetch_failed');
}

export async function changeResumeStatus(payload: {
  resumeId: number;
  stateId: number;
  expectedStateId: number;
  date: string;
}): Promise<ApiResponse & { stateId: number }> {
  return apiRequest<ApiResponse & { stateId: number }>('/changeResumeStatus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    fallbackKey: 'api.error.status_change_failed',
  });
}

// ==================== Contacts & Companies ====================

export async function createOrUpdateContact(payload: Contact): Promise<Contact> {
  return apiRequest<Contact>('/createOrUpdateContact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    fallbackKey: 'api.error.contact_save_failed',
  });
}

export async function getCompanies(isRecruter = false): Promise<Company[]> {
  return apiRequest<Company[]>(`/companies?isRecruter=${isRecruter || false}`, {
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.company_fetch_failed',
  });
}

export async function getContacts(params: {
  refId: number;
  companyId: number;
}): Promise<Contact[]> {
  const { refId, companyId } = params;

  return apiRequest<Contact[]>(`/contacts?ref=${refId}&company=${companyId}`, {
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.contact_fetch_failed',
  });
}

// ==================== Consent (S-03, ADR-10) ====================

/** Einwilligung, wie sie der Server in user_consent speichert. */
export interface ServerConsent {
  necessary: boolean;
  analytics: boolean;
  decidedAt: string | null;
  withdrawnAt: string | null;
  version: number;
}

/** Ergebnis von GET /me/consent: auth=false bedeutet "nicht eingeloggt". */
export type MeConsentResult = { auth: false } | { auth: true; consent: ServerConsent | null };

function readConsentData(data: {
  success: boolean;
  consent: ServerConsent | null;
  error?: string;
}): ServerConsent | null {
  if (!data.success) {
    // Server meldet Fehler trotz 200 – Key aus dem Body, sonst Global-Fallback.
    throw new ApiError(0, data.error ?? 'api.error.server');
  }

  return data.consent;
}

/**
 * GET /me/consent – 401 wird als "nicht eingeloggt" gemeldet (kein Fehler),
 * damit der Sync lokale Entscheidungen anonymer Nutzer unangetastet lässt.
 */
export async function getMeConsent(): Promise<MeConsentResult> {
  try {
    const data = await apiRequest<{
      success: boolean;
      consent: ServerConsent | null;
      error?: string;
    }>('/me/consent', { fallbackKey: 'api.error.server' });

    return { auth: true, consent: readConsentData(data) };
  } catch (e: unknown) {
    if (e instanceof ApiError && e.status === 401) {
      return { auth: false };
    }

    throw e;
  }
}

/** POST /me/consent – speichert die Entscheidung (necessary immer true). */
export async function saveMeConsent(
  analytics: boolean,
  version: number
): Promise<ServerConsent | null> {
  const data = await apiRequest<{
    success: boolean;
    consent: ServerConsent | null;
    error?: string;
  }>('/me/consent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ analytics, version }),
    fallbackKey: 'api.error.server',
  });

  return readConsentData(data);
}

/** POST /me/consent/withdraw – Widerruf; die Historie bleibt auf dem Server. */
export async function withdrawMeConsent(): Promise<ServerConsent | null> {
  const data = await apiRequest<{
    success: boolean;
    consent: ServerConsent | null;
    error?: string;
  }>('/me/consent/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    fallbackKey: 'api.error.server',
  });

  return readConsentData(data);
}
