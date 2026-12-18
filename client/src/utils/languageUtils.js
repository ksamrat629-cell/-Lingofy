export const PRIMARY_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', flagLabel: 'EN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flagLabel: 'HI' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flagLabel: 'JA' },
];

export function formatLanguageName(code, languages = PRIMARY_LANGUAGES) {
  const match = languages.find((l) => l.code === code) || PRIMARY_LANGUAGES.find((l) => l.code === code);
  if (!match) return code ? code.toUpperCase() : 'EN';
  return match.nativeName !== match.name
    ? `${match.name} (${match.nativeName})`
    : match.name;
}

export function formatRelativeTime(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
