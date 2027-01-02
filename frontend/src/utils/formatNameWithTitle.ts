export function formatNameWithTitle(
  name: string,
  title?: string | null,
  position?: 'prefix' | 'suffix' | null
): string {
  const cleanName = name.trim();
  const cleanTitle = title?.trim();

  if (!cleanTitle || !position) return cleanName;
  if (!cleanName) return cleanTitle;

  return position === 'suffix' ? `${cleanName}, ${cleanTitle}` : `${cleanTitle} ${cleanName}`;
}
