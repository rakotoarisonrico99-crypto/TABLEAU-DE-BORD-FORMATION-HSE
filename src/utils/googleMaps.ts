export const GOOGLE_MAPS_API_KEY: string =
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
  (typeof __GOOGLE_MAPS_API_KEY__ !== 'undefined' ? __GOOGLE_MAPS_API_KEY__ : '') ||
  '';

export const GOOGLE_MAPS_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

const SITE_QUERY_ALIASES: Record<string, string> = {
  ANALAMANAGA: 'Analamanga, Madagascar',
  'DIEGO TELMA': 'Antsiranana, Madagascar',
  'ARIVONIMAMO HUB': 'Arivonimamo, Madagascar',
  'MORONDAVA SANFILY': 'Morondava, Madagascar',
  'SAMBAVA TELMA': 'Sambava, Madagascar',
  'ANTALAHA VILLE BASSE': 'Antalaha, Madagascar',
};

export function normalizeMadagascarPlace(rawPlace: string): string {
  const cleaned = rawPlace.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const upper = cleaned.toUpperCase();
  if (SITE_QUERY_ALIASES[upper]) {
    return SITE_QUERY_ALIASES[upper];
  }
  if (/madagascar/i.test(cleaned)) {
    return cleaned;
  }
  return `${cleaned}, Madagascar`;
}

export function addHoursToClockFR(heureDepart: string, durationHours: number): string {
  const match = /^(\d{1,2})\s*[h:]\s*(\d{2})$/i.exec(heureDepart.trim());
  const baseMinutes = match
    ? Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10)
    : 5 * 60;
  const addedMinutes = Math.round(durationHours * 60);
  const totalMinutes = ((baseMinutes + addedMinutes) % (24 * 60) + 24 * 60) % (24 * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}h${mm}`;
}

export function isGmpQuotaError(err: unknown): boolean {
  if (!err) return false;
  const text =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object'
        ? JSON.stringify(err)
        : String(err);
  return (
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError') ||
    text.includes('429')
  );
}

export function triggerGmpQuotaExceeded(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}
