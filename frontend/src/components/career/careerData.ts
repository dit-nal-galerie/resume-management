import { apiRequest } from '../../shared/api/apiRequest';

export type CareerType = 'education' | 'experience';
export type CareerCategory = 'Schule' | 'Studium' | 'Weiterbildung' | 'Arbeit';
export type CareerValues = {
  category?: CareerCategory;
  start_date: string;
  end_date: string | null;
  institution?: string;
  field_of_study?: string;
  qualification?: string;
  employer?: string;
  position?: string;
  responsibilities?: string;
};
export type CareerEntry = CareerValues & { id: number };

export function entriesForCategory(
  entries: CareerEntry[],
  category: CareerCategory
): CareerEntry[] {
  return entries
    .filter((entry) => entry.category === category)
    .sort((a, b) => (b.start_date ?? '').localeCompare(a.start_date ?? ''));
}

export const fields: Record<CareerType, Exclude<keyof CareerValues, 'category'>[]> = {
  education: ['institution', 'field_of_study', 'qualification', 'start_date', 'end_date'],
  experience: ['employer', 'position', 'responsibilities', 'start_date', 'end_date'],
};

function validDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1000 || month < 1 || month > 12 || day < 1) return false;
  const days = [
    31,
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  return day <= days[month - 1];
}

export function careerErrors(
  type: CareerType,
  values: CareerValues
): Partial<Record<keyof CareerValues, string>> {
  const errors: Partial<Record<keyof CareerValues, string>> = {};

  fields[type].forEach((field) => {
    const value = values[field] ?? '';

    if (field === 'end_date') {
      if (value && !validDate(value)) errors[field] = 'date';
      else if (value && validDate(values.start_date) && value < values.start_date)
        errors[field] = 'dateOrder';
    } else if (!value.trim()) errors[field] = 'required';
    else if (field === 'start_date' && !validDate(value)) errors[field] = 'date';
    else if (field === 'responsibilities' && new TextEncoder().encode(value).length > 65535)
      errors[field] = 'bytes';
    else if (
      field !== 'responsibilities' &&
      field !== 'start_date' &&
      Array.from(value).length > 255
    )
      errors[field] = 'length';
  });

  return errors;
}

export function validCareerValues(type: CareerType, values: CareerValues): boolean {
  return Object.keys(careerErrors(type, values)).length === 0;
}

export async function listCareer(
  type: CareerType,
  identity: number,
  signal?: AbortSignal
): Promise<CareerEntry[]> {
  return (
    await apiRequest<{ success: boolean; entries: CareerEntry[] }>(`/me/${type}`, {
      headers: { 'X-Expected-Login-Id': String(identity) },
      signal,
    })
  ).entries;
}

export async function saveCareer(
  type: CareerType,
  values: CareerValues,
  id: number | undefined,
  identity: number,
  sid?: string
): Promise<CareerEntry> {
  const result = await apiRequest<{ entry: CareerEntry }>(
    `/me/${type}${id === undefined ? '' : `/${id}`}`,
    {
      method: id === undefined ? 'POST' : 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Expected-Login-Id': String(identity),
        ...(sid ? { 'X-Expected-Session-Id': sid } : {}),
      },
      body: JSON.stringify(values),
    }
  );

  return result.entry;
}

export async function deleteCareer(
  type: CareerType,
  id: number,
  identity: number,
  sid?: string
): Promise<void> {
  await apiRequest(`/me/${type}/${id}`, {
    method: 'DELETE',
    headers: {
      'X-Expected-Login-Id': String(identity),
      ...(sid ? { 'X-Expected-Session-Id': sid } : {}),
    },
  });
}
