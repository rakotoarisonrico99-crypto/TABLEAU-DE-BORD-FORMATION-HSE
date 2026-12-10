export const MADAGASCAR_LOCALITIES_47 = [
  'Ambanja',
  'Ambatolampy',
  'Ambatondrazaka',
  'Ambilobe',
  'Ambositra',
  'Amparafaravola',
  'Analakely',
  'Andapa',
  'Ankazobe',
  'Antalaha',
  'Antananarivo',
  'Antsirabe',
  'Antsiranana',
  'Antsohihy',
  'Brickaville',
  'Diégo',
  'Fianarantsoa',
  'Fénérive Est',
  'Fort-Dauphin',
  'Galaxy',
  'Iavoloha',
  'Ihosy',
  'Imeritsiatosika',
  'Maevatanana',
  'Mahajanga',
  'Mahanoro',
  'Maintirano',
  'Manakara',
  'Mananara',
  'Mananara Nord',
  'Mananjary',
  'Maroantsetra',
  'Miandrivazo',
  'Moramanga',
  'Morondava',
  'Nosy Be',
  'Port Bergé',
  'Sainte Marie',
  'Sakaraha',
  'Sambava',
  'Talatamaty',
  'Tamatave',
  'Toamasina',
  'Tolagnaro',
  'Toliara',
  'Tsiroanomandidy',
  'Vohémar',
] as const;

export type MadagascarLocality = (typeof MADAGASCAR_LOCALITIES_47)[number];

export type MadagascarCorridorZone =
  | 'Centre · Grand Antananarivo'
  | 'Axe RN1 / RN4 · Itasy & Betsiboka'
  | 'Axe RN7 · Hautes Terres & Grand Sud'
  | 'Axe RN2 / RN44 · Est & Alaotra'
  | 'Axe Nord-Est · Analanjirofo & SAVA'
  | 'Axe RN4 / RN6 · Boeny, Sofia & Diana'
  | 'Axe Sud-Est · Vatovavy, Fitovinany & Anosy'
  | 'Axe Ouest · Menabe & Melaky';

export interface LocalityMetadata {
  name: MadagascarLocality;
  zone: MadagascarCorridorZone;
  recommendedMonth: number; // 1..12 geographic grouping
  lat: number;
  lng: number;
  distanceFromTanaKm: number;
  hoursFromTana: number;
  routeHighway: string;
}

export const MADAGASCAR_LOCALITY_META: Record<MadagascarLocality, LocalityMetadata> = {
  Antananarivo: {
    name: 'Antananarivo',
    zone: 'Centre · Grand Antananarivo',
    recommendedMonth: 1,
    lat: -18.8792,
    lng: 47.5079,
    distanceFromTanaKm: 0,
    hoursFromTana: 0.5,
    routeHighway: 'Urbain Antananarivo',
  },
  Analakely: {
    name: 'Analakely',
    zone: 'Centre · Grand Antananarivo',
    recommendedMonth: 1,
    lat: -18.9094,
    lng: 47.5218,
    distanceFromTanaKm: 5,
    hoursFromTana: 0.5,
    routeHighway: 'Urbain Antananarivo',
  },
  Galaxy: {
    name: 'Galaxy',
    zone: 'Centre · Grand Antananarivo',
    recommendedMonth: 1,
    lat: -18.865,
    lng: 47.516,
    distanceFromTanaKm: 9,
    hoursFromTana: 0.75,
    routeHighway: 'Andraharo / Grand Tana',
  },
  Talatamaty: {
    name: 'Talatamaty',
    zone: 'Centre · Grand Antananarivo',
    recommendedMonth: 1,
    lat: -18.8235,
    lng: 47.4608,
    distanceFromTanaKm: 15,
    hoursFromTana: 1,
    routeHighway: 'RN4 / Périphérie Nord',
  },
  Iavoloha: {
    name: 'Iavoloha',
    zone: 'Centre · Grand Antananarivo',
    recommendedMonth: 1,
    lat: -19.005,
    lng: 47.525,
    distanceFromTanaKm: 16,
    hoursFromTana: 1,
    routeHighway: 'RN7 / Périphérie Sud',
  },
  Imeritsiatosika: {
    name: 'Imeritsiatosika',
    zone: 'Axe RN1 / RN4 · Itasy & Betsiboka',
    recommendedMonth: 2,
    lat: -18.9833,
    lng: 47.2667,
    distanceFromTanaKm: 28,
    hoursFromTana: 1.2,
    routeHighway: 'RN1',
  },
  Tsiroanomandidy: {
    name: 'Tsiroanomandidy',
    zone: 'Axe RN1 / RN4 · Itasy & Betsiboka',
    recommendedMonth: 2,
    lat: -18.7717,
    lng: 46.0469,
    distanceFromTanaKm: 215,
    hoursFromTana: 5,
    routeHighway: 'RN1',
  },
  Ankazobe: {
    name: 'Ankazobe',
    zone: 'Axe RN1 / RN4 · Itasy & Betsiboka',
    recommendedMonth: 2,
    lat: -18.3167,
    lng: 47.1167,
    distanceFromTanaKm: 95,
    hoursFromTana: 2.5,
    routeHighway: 'RN4',
  },
  Maevatanana: {
    name: 'Maevatanana',
    zone: 'Axe RN1 / RN4 · Itasy & Betsiboka',
    recommendedMonth: 2,
    lat: -16.95,
    lng: 46.8333,
    distanceFromTanaKm: 315,
    hoursFromTana: 6.5,
    routeHighway: 'RN4',
  },
  Moramanga: {
    name: 'Moramanga',
    zone: 'Axe RN2 / RN44 · Est & Alaotra',
    recommendedMonth: 3,
    lat: -18.9495,
    lng: 48.2301,
    distanceFromTanaKm: 115,
    hoursFromTana: 2.8,
    routeHighway: 'RN2',
  },
  Ambatondrazaka: {
    name: 'Ambatondrazaka',
    zone: 'Axe RN2 / RN44 · Est & Alaotra',
    recommendedMonth: 3,
    lat: -17.8333,
    lng: 48.4167,
    distanceFromTanaKm: 255,
    hoursFromTana: 6,
    routeHighway: 'RN2 / RN44',
  },
  Amparafaravola: {
    name: 'Amparafaravola',
    zone: 'Axe RN2 / RN44 · Est & Alaotra',
    recommendedMonth: 3,
    lat: -17.5876,
    lng: 48.2239,
    distanceFromTanaKm: 305,
    hoursFromTana: 7.2,
    routeHighway: 'RN2 / RN44',
  },
  Brickaville: {
    name: 'Brickaville',
    zone: 'Axe RN2 / RN44 · Est & Alaotra',
    recommendedMonth: 4,
    lat: -18.8167,
    lng: 49.0667,
    distanceFromTanaKm: 250,
    hoursFromTana: 5.5,
    routeHighway: 'RN2',
  },
  Toamasina: {
    name: 'Toamasina',
    zone: 'Axe RN2 / RN44 · Est & Alaotra',
    recommendedMonth: 4,
    lat: -18.1492,
    lng: 49.4023,
    distanceFromTanaKm: 355,
    hoursFromTana: 7.5,
    routeHighway: 'RN2',
  },
  Tamatave: {
    name: 'Tamatave',
    zone: 'Axe RN2 / RN44 · Est & Alaotra',
    recommendedMonth: 4,
    lat: -18.1492,
    lng: 49.4023,
    distanceFromTanaKm: 355,
    hoursFromTana: 7.5,
    routeHighway: 'RN2',
  },
  Mahanoro: {
    name: 'Mahanoro',
    zone: 'Axe RN2 / RN44 · Est & Alaotra',
    recommendedMonth: 4,
    lat: -19.9,
    lng: 48.8,
    distanceFromTanaKm: 370,
    hoursFromTana: 8.5,
    routeHighway: 'RN2 / RN11a',
  },
  'Fénérive Est': {
    name: 'Fénérive Est',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 5,
    lat: -17.376,
    lng: 49.4106,
    distanceFromTanaKm: 458,
    hoursFromTana: 9.5,
    routeHighway: 'RN2 / RN5',
  },
  'Sainte Marie': {
    name: 'Sainte Marie',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 5,
    lat: -16.9,
    lng: 49.9,
    distanceFromTanaKm: 510,
    hoursFromTana: 12,
    routeHighway: 'RN5 + Traversée maritime / Vol',
  },
  Mananara: {
    name: 'Mananara',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 5,
    lat: -16.1667,
    lng: 49.7667,
    distanceFromTanaKm: 635,
    hoursFromTana: 16,
    routeHighway: 'RN5',
  },
  'Mananara Nord': {
    name: 'Mananara Nord',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 5,
    lat: -16.1686,
    lng: 49.7662,
    distanceFromTanaKm: 640,
    hoursFromTana: 16,
    routeHighway: 'RN5',
  },
  Maroantsetra: {
    name: 'Maroantsetra',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 5,
    lat: -15.4369,
    lng: 49.7387,
    distanceFromTanaKm: 750,
    hoursFromTana: 20,
    routeHighway: 'RN5 / Liaison maritime ou aérienne',
  },
  Sambava: {
    name: 'Sambava',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 6,
    lat: -14.2667,
    lng: 50.1667,
    distanceFromTanaKm: 1150,
    hoursFromTana: 22,
    routeHighway: 'RN6 / RN5a',
  },
  Antalaha: {
    name: 'Antalaha',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 6,
    lat: -14.8996,
    lng: 50.2788,
    distanceFromTanaKm: 1235,
    hoursFromTana: 24,
    routeHighway: 'RN5a / RN53',
  },
  Andapa: {
    name: 'Andapa',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 6,
    lat: -14.6517,
    lng: 49.6494,
    distanceFromTanaKm: 1260,
    hoursFromTana: 24.5,
    routeHighway: 'RN5a / RN3b',
  },
  Vohémar: {
    name: 'Vohémar',
    zone: 'Axe Nord-Est · Analanjirofo & SAVA',
    recommendedMonth: 6,
    lat: -13.3597,
    lng: 50.0042,
    distanceFromTanaKm: 1090,
    hoursFromTana: 20.5,
    routeHighway: 'RN5a',
  },
  Ambatolampy: {
    name: 'Ambatolampy',
    zone: 'Axe RN7 · Hautes Terres & Grand Sud',
    recommendedMonth: 7,
    lat: -19.3833,
    lng: 47.4167,
    distanceFromTanaKm: 68,
    hoursFromTana: 1.8,
    routeHighway: 'RN7',
  },
  Antsirabe: {
    name: 'Antsirabe',
    zone: 'Axe RN7 · Hautes Terres & Grand Sud',
    recommendedMonth: 7,
    lat: -19.8659,
    lng: 47.0333,
    distanceFromTanaKm: 169,
    hoursFromTana: 3.5,
    routeHighway: 'RN7',
  },
  Ambositra: {
    name: 'Ambositra',
    zone: 'Axe RN7 · Hautes Terres & Grand Sud',
    recommendedMonth: 7,
    lat: -20.5303,
    lng: 47.2434,
    distanceFromTanaKm: 258,
    hoursFromTana: 5.5,
    routeHighway: 'RN7',
  },
  Fianarantsoa: {
    name: 'Fianarantsoa',
    zone: 'Axe RN7 · Hautes Terres & Grand Sud',
    recommendedMonth: 7,
    lat: -21.4527,
    lng: 47.0857,
    distanceFromTanaKm: 410,
    hoursFromTana: 8.5,
    routeHighway: 'RN7',
  },
  Ihosy: {
    name: 'Ihosy',
    zone: 'Axe RN7 · Hautes Terres & Grand Sud',
    recommendedMonth: 8,
    lat: -22.4029,
    lng: 46.1258,
    distanceFromTanaKm: 610,
    hoursFromTana: 11.5,
    routeHighway: 'RN7',
  },
  Sakaraha: {
    name: 'Sakaraha',
    zone: 'Axe RN7 · Hautes Terres & Grand Sud',
    recommendedMonth: 8,
    lat: -22.9098,
    lng: 44.5333,
    distanceFromTanaKm: 800,
    hoursFromTana: 14.5,
    routeHighway: 'RN7',
  },
  Toliara: {
    name: 'Toliara',
    zone: 'Axe RN7 · Hautes Terres & Grand Sud',
    recommendedMonth: 8,
    lat: -23.35,
    lng: 43.6667,
    distanceFromTanaKm: 930,
    hoursFromTana: 16.5,
    routeHighway: 'RN7',
  },
  Mananjary: {
    name: 'Mananjary',
    zone: 'Axe Sud-Est · Vatovavy, Fitovinany & Anosy',
    recommendedMonth: 9,
    lat: -21.2167,
    lng: 48.3333,
    distanceFromTanaKm: 520,
    hoursFromTana: 11,
    routeHighway: 'RN7 / RN25 / RN11',
  },
  Manakara: {
    name: 'Manakara',
    zone: 'Axe Sud-Est · Vatovavy, Fitovinany & Anosy',
    recommendedMonth: 9,
    lat: -22.1333,
    lng: 48.0167,
    distanceFromTanaKm: 575,
    hoursFromTana: 12,
    routeHighway: 'RN7 / RN25 / RN12',
  },
  Tolagnaro: {
    name: 'Tolagnaro',
    zone: 'Axe Sud-Est · Vatovavy, Fitovinany & Anosy',
    recommendedMonth: 9,
    lat: -25.0324,
    lng: 46.9833,
    distanceFromTanaKm: 1090,
    hoursFromTana: 22,
    routeHighway: 'RN7 / RN13',
  },
  'Fort-Dauphin': {
    name: 'Fort-Dauphin',
    zone: 'Axe Sud-Est · Vatovavy, Fitovinany & Anosy',
    recommendedMonth: 9,
    lat: -25.0324,
    lng: 46.9833,
    distanceFromTanaKm: 1090,
    hoursFromTana: 22,
    routeHighway: 'RN7 / RN13',
  },
  Mahajanga: {
    name: 'Mahajanga',
    zone: 'Axe RN4 / RN6 · Boeny, Sofia & Diana',
    recommendedMonth: 10,
    lat: -15.7167,
    lng: 46.3167,
    distanceFromTanaKm: 560,
    hoursFromTana: 10.5,
    routeHighway: 'RN4',
  },
  'Port Bergé': {
    name: 'Port Bergé',
    zone: 'Axe RN4 / RN6 · Boeny, Sofia & Diana',
    recommendedMonth: 10,
    lat: -15.5667,
    lng: 47.6167,
    distanceFromTanaKm: 545,
    hoursFromTana: 10.5,
    routeHighway: 'RN4 / RN6',
  },
  Antsohihy: {
    name: 'Antsohihy',
    zone: 'Axe RN4 / RN6 · Boeny, Sofia & Diana',
    recommendedMonth: 10,
    lat: -14.8796,
    lng: 47.9875,
    distanceFromTanaKm: 685,
    hoursFromTana: 13,
    routeHighway: 'RN6',
  },
  Ambanja: {
    name: 'Ambanja',
    zone: 'Axe RN4 / RN6 · Boeny, Sofia & Diana',
    recommendedMonth: 11,
    lat: -13.6833,
    lng: 48.45,
    distanceFromTanaKm: 845,
    hoursFromTana: 16,
    routeHighway: 'RN6',
  },
  'Nosy Be': {
    name: 'Nosy Be',
    zone: 'Axe RN4 / RN6 · Boeny, Sofia & Diana',
    recommendedMonth: 11,
    lat: -13.3167,
    lng: 48.2667,
    distanceFromTanaKm: 880,
    hoursFromTana: 17.5,
    routeHighway: 'RN6 + Vedette Ankify',
  },
  Ambilobe: {
    name: 'Ambilobe',
    zone: 'Axe RN4 / RN6 · Boeny, Sofia & Diana',
    recommendedMonth: 11,
    lat: -13.2,
    lng: 49.05,
    distanceFromTanaKm: 950,
    hoursFromTana: 18,
    routeHighway: 'RN6',
  },
  Antsiranana: {
    name: 'Antsiranana',
    zone: 'Axe RN4 / RN6 · Boeny, Sofia & Diana',
    recommendedMonth: 11,
    lat: -12.2787,
    lng: 49.2917,
    distanceFromTanaKm: 1080,
    hoursFromTana: 20,
    routeHighway: 'RN6',
  },
  Diégo: {
    name: 'Diégo',
    zone: 'Axe RN4 / RN6 · Boeny, Sofia & Diana',
    recommendedMonth: 11,
    lat: -12.2787,
    lng: 49.2917,
    distanceFromTanaKm: 1080,
    hoursFromTana: 20,
    routeHighway: 'RN6',
  },
  Miandrivazo: {
    name: 'Miandrivazo',
    zone: 'Axe Ouest · Menabe & Melaky',
    recommendedMonth: 12,
    lat: -19.5333,
    lng: 45.4667,
    distanceFromTanaKm: 390,
    hoursFromTana: 8,
    routeHighway: 'RN7 / RN34',
  },
  Morondava: {
    name: 'Morondava',
    zone: 'Axe Ouest · Menabe & Melaky',
    recommendedMonth: 12,
    lat: -20.2887,
    lng: 44.3178,
    distanceFromTanaKm: 660,
    hoursFromTana: 12.5,
    routeHighway: 'RN7 / RN34 / RN35',
  },
  Maintirano: {
    name: 'Maintirano',
    zone: 'Axe Ouest · Menabe & Melaky',
    recommendedMonth: 12,
    lat: -18.0667,
    lng: 44.0167,
    distanceFromTanaKm: 520,
    hoursFromTana: 16,
    routeHighway: 'RN1bis / RN8a',
  },
};

function normalizeTextKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();
}

const LOCALITY_NORMALIZED_MAP = new Map<string, MadagascarLocality>();
for (const loc of MADAGASCAR_LOCALITIES_47) {
  LOCALITY_NORMALIZED_MAP.set(normalizeTextKey(loc), loc);
}
// Common aliases in Excel sheets
LOCALITY_NORMALIZED_MAP.set('diego suarez', 'Diégo');
LOCALITY_NORMALIZED_MAP.set('diego', 'Diégo');
LOCALITY_NORMALIZED_MAP.set('tana', 'Antananarivo');
LOCALITY_NORMALIZED_MAP.set('antananarivo renivohitra', 'Antananarivo');
LOCALITY_NORMALIZED_MAP.set('fenerive est', 'Fénérive Est');
LOCALITY_NORMALIZED_MAP.set('fort dauphin', 'Fort-Dauphin');
LOCALITY_NORMALIZED_MAP.set('port berge', 'Port Bergé');
LOCALITY_NORMALIZED_MAP.set('vohemar', 'Vohémar');
LOCALITY_NORMALIZED_MAP.set('ste marie', 'Sainte Marie');
LOCALITY_NORMALIZED_MAP.set('nosy be hell ville', 'Nosy Be');

export function resolveMadagascarLocality(raw?: string | null): MadagascarLocality | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const exact = MADAGASCAR_LOCALITIES_47.find((loc) => loc === trimmed);
  if (exact) return exact;

  const norm = normalizeTextKey(trimmed);
  if (LOCALITY_NORMALIZED_MAP.has(norm)) {
    return LOCALITY_NORMALIZED_MAP.get(norm)!;
  }

  for (const [key, loc] of LOCALITY_NORMALIZED_MAP.entries()) {
    if (norm.includes(key) || key.includes(norm)) {
      return loc;
    }
  }
  return null;
}

export function getCanonicalCityGroup(loc: MadagascarLocality): string {
  if (loc === 'Diégo' || loc === 'Antsiranana') return 'ANTSIRANANA';
  if (loc === 'Tamatave' || loc === 'Toamasina') return 'TOAMASINA';
  if (loc === 'Fort-Dauphin' || loc === 'Tolagnaro') return 'TOLAGNARO';
  if (loc === 'Mananara' || loc === 'Mananara Nord') return 'MANANARA_NORD';
  if (
    loc === 'Analakely' ||
    loc === 'Antananarivo' ||
    loc === 'Galaxy' ||
    loc === 'Iavoloha' ||
    loc === 'Talatamaty'
  ) {
    return 'GRAND_TANA';
  }
  return loc;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface TravelLegEstimate {
  from: MadagascarLocality;
  to: MadagascarLocality;
  distanceKm: number;
  hours: number;
  costAr: number;
  routeLabel: string;
  key: string;
}

export function getTravelLegKey(from: string, to: string): string {
  return `${from}-->${to}`;
}

export function estimateMadagascarTravelLeg(
  from: MadagascarLocality,
  to: MadagascarLocality,
  overrides?: Record<string, { hours?: number; distanceKm?: number; costAr?: number }>,
): TravelLegEstimate {
  const key = getTravelLegKey(from, to);
  const reverseKey = getTravelLegKey(to, from);
  const override = overrides?.[key] ?? overrides?.[reverseKey];

  const metaA = MADAGASCAR_LOCALITY_META[from];
  const metaB = MADAGASCAR_LOCALITY_META[to];

  let distanceKm = 0;
  let hours = 0.5;
  let routeLabel = metaB.routeHighway;

  if (from === to) {
    distanceKm = 0;
    hours = 0.5;
    routeLabel = `Sur place (${to})`;
  } else if (getCanonicalCityGroup(from) === getCanonicalCityGroup(to)) {
    distanceKm = Math.max(4, Math.round(haversineKm(metaA.lat, metaA.lng, metaB.lat, metaB.lng) * 1.35));
    hours = Math.max(0.5, Math.round((distanceKm / 25) * 2) / 2);
    routeLabel = `Urbain / Périphérie (${from} → ${to})`;
  } else if (getCanonicalCityGroup(from) === 'GRAND_TANA') {
    distanceKm = metaB.distanceFromTanaKm;
    hours = metaB.hoursFromTana;
    routeLabel = `${metaB.routeHighway} (${from} → ${to})`;
  } else if (getCanonicalCityGroup(to) === 'GRAND_TANA') {
    distanceKm = metaA.distanceFromTanaKm;
    hours = metaA.hoursFromTana;
    routeLabel = `${metaA.routeHighway} (${from} → ${to})`;
  } else if (metaA.zone === metaB.zone) {
    const airKm = haversineKm(metaA.lat, metaA.lng, metaB.lat, metaB.lng);
    distanceKm = Math.max(15, Math.round(airKm * 1.38));
    // Average Madagascar secondary/corridor speed ~42 km/h
    const avgSpeed = metaA.zone.includes('Nord-Est') || metaA.zone.includes('Ouest') ? 32 : 44;
    hours = Math.max(1, Math.round((distanceKm / avgSpeed) * 2) / 2);
    routeLabel = `Corridor ${metaA.zone.split('·')[0].trim()} (${from} → ${to})`;
  } else {
    // Inter-corridor: check if direct chord is closer than routing via Antananarivo
    const directRoadKm = Math.round(haversineKm(metaA.lat, metaA.lng, metaB.lat, metaB.lng) * 1.48);
    const viaTanaKm = metaA.distanceFromTanaKm + metaB.distanceFromTanaKm;
    if (directRoadKm * 1.15 < viaTanaKm) {
      distanceKm = directRoadKm;
      hours = Math.max(2, Math.round((distanceKm / 40) * 2) / 2);
      routeLabel = `Liaison inter-régionale (${from} → ${to})`;
    } else {
      distanceKm = viaTanaKm;
      hours = Math.round((metaA.hoursFromTana + metaB.hoursFromTana) * 2) / 2;
      routeLabel = `Via Antananarivo (${from} → Tana → ${to})`;
    }
  }

  const finalDistanceKm =
    override?.distanceKm !== undefined && Number.isFinite(override.distanceKm)
      ? Math.max(0, override.distanceKm)
      : distanceKm;
  const finalHours =
    override?.hours !== undefined && Number.isFinite(override.hours)
      ? Math.max(0.5, override.hours)
      : hours;
  // Default logistic estimate in Ariary (fuel + per diem scale)
  const estimatedCostAr = Math.round((finalDistanceKm * 850 + Math.ceil(finalHours / 8) * 180000) / 1000) * 1000;
  const finalCostAr =
    override?.costAr !== undefined && Number.isFinite(override.costAr)
      ? Math.max(0, override.costAr)
      : estimatedCostAr;

  return {
    from,
    to,
    distanceKm: finalDistanceKm,
    hours: finalHours,
    costAr: finalCostAr,
    routeLabel,
    key,
  };
}
