import React from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import {
  MONTHLY_DATA,
  ModuleCode,
  ModuleRecord,
  ParticipantEntry,
  REPORT_STATUS_META,
  computeAbsenteismeRate,
  formatDateFR,
  formatDateRangeFR,
  getEntryReportStatus,
} from '../data/hse2026Data';

export type AbsentFilterMode = 'ALL' | 'WITH_ABSENTS' | 'NO_ABSENTS';
export type RealisationTypeFilter = 'ALL' | 'interne' | 'axu';

export interface HistoryFiltersState {
  query: string;
  moduleCode: 'ALL' | ModuleCode;
  realisationType: RealisationTypeFilter;
  moisNum: 'ALL' | number;
  lieu: 'ALL' | string;
  absentMode: AbsentFilterMode;
}

export const DEFAULT_HISTORY_FILTERS: HistoryFiltersState = {
  query: '',
  moduleCode: 'ALL',
  realisationType: 'ALL',
  moisNum: 'ALL',
  lieu: 'ALL',
  absentMode: 'ALL',
};

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function hasActiveHistoryFilters(filters: HistoryFiltersState): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.moduleCode !== 'ALL' ||
    filters.realisationType !== 'ALL' ||
    filters.moisNum !== 'ALL' ||
    filters.lieu !== 'ALL' ||
    filters.absentMode !== 'ALL'
  );
}

export function filterHistoryEntries(
  entries: ParticipantEntry[],
  filters: HistoryFiltersState,
): ParticipantEntry[] {
  const q = normalizeSearchText(filters.query);

  return entries.filter((e) => {
    if (filters.moduleCode !== 'ALL' && e.moduleCode !== filters.moduleCode) {
      return false;
    }
    if (filters.realisationType !== 'ALL' && e.type !== filters.realisationType) {
      return false;
    }
    if (filters.moisNum !== 'ALL' && e.moisNum !== filters.moisNum) {
      return false;
    }
    if (filters.lieu !== 'ALL' && (e.lieuFormation ?? '').trim() !== filters.lieu) {
      return false;
    }
    if (filters.absentMode === 'WITH_ABSENTS' && e.absentCount <= 0) {
      return false;
    }
    if (filters.absentMode === 'NO_ABSENTS' && e.absentCount > 0) {
      return false;
    }

    if (!q) return true;

    const monthName = MONTHLY_DATA.find((m) => m.moisNum === e.moisNum)?.mois ?? '';
    const searchable = normalizeSearchText(
      [
        e.moduleCode,
        e.intituleFormation,
        e.moduleExcel ?? '',
        formatDateFR(e.dateFormation),
        formatDateRangeFR(e.dateFormation, e.dateFin),
        e.dateFormation,
        monthName,
        e.lieuFormation ?? '',
        e.type === 'interne' ? 'interne' : 'partenaire axu',
        REPORT_STATUS_META[getEntryReportStatus(e)].label,
        e.note ?? '',
        e.remarqueExcel ?? '',
        String(computeAbsenteismeRate(e.participants, e.absentCount)),
      ].join(' '),
    );

    const terms = q.split(/\s+/).filter(Boolean);
    return terms.every((term) => searchable.includes(term));
  });
}

interface HistoryFilterBarProps {
  entries: ParticipantEntry[];
  filteredCount: number;
  modules: ModuleRecord[];
  filters: HistoryFiltersState;
  onChange: (next: HistoryFiltersState) => void;
  compact?: boolean;
}

export const HistoryFilterBar: React.FC<HistoryFilterBarProps> = ({
  entries,
  filteredCount,
  modules,
  filters,
  onChange,
  compact = false,
}) => {
  const uniqueLieux = Array.from(
    new Set(
      entries
        .map((e) => (e.lieuFormation ?? '').trim())
        .filter((val) => val.length > 0),
    ),
  ).sort((a, b) => a.localeCompare(b, 'fr'));

  const availableMonths = MONTHLY_DATA.filter((m) =>
    entries.some((e) => e.moisNum === m.moisNum),
  );

  const isFiltered = hasActiveHistoryFilters(filters);

  const activeChips: { key: string; label: string; onClear: () => void }[] = [];

  if (filters.query.trim() !== '') {
    activeChips.push({
      key: 'query',
      label: `« ${filters.query.trim()} »`,
      onClear: () => onChange({ ...filters, query: '' }),
    });
  }

  if (filters.moisNum !== 'ALL') {
    const monthLabel =
      MONTHLY_DATA.find((m) => m.moisNum === filters.moisNum)?.mois ?? `Mois ${filters.moisNum}`;
    activeChips.push({
      key: 'mois',
      label: monthLabel,
      onClear: () => onChange({ ...filters, moisNum: 'ALL' }),
    });
  }

  if (filters.moduleCode !== 'ALL') {
    const mod = modules.find((m) => m.code === filters.moduleCode);
    activeChips.push({
      key: 'module',
      label: mod ? `${mod.code} — ${mod.module}` : filters.moduleCode,
      onClear: () => onChange({ ...filters, moduleCode: 'ALL' }),
    });
  }

  if (filters.realisationType !== 'ALL') {
    activeChips.push({
      key: 'realisationType',
      label: filters.realisationType === 'interne' ? 'Réalisé par : INTERNE' : 'Réalisé par : AXU',
      onClear: () => onChange({ ...filters, realisationType: 'ALL' }),
    });
  }

  if (filters.lieu !== 'ALL') {
    activeChips.push({
      key: 'lieu',
      label: filters.lieu,
      onClear: () => onChange({ ...filters, lieu: 'ALL' }),
    });
  }

  if (filters.absentMode !== 'ALL') {
    const modeLabels: Record<Exclude<AbsentFilterMode, 'ALL'>, string> = {
      WITH_ABSENTS: 'Avec absents',
      NO_ABSENTS: '100 % présents',
    };
    activeChips.push({
      key: 'absentMode',
      label: modeLabels[filters.absentMode],
      onClear: () => onChange({ ...filters, absentMode: 'ALL' }),
    });
  }

  const selectBaseClass =
    'appearance-none w-full h-9 pl-3.5 pr-8 text-xs font-medium rounded-lg text-white cursor-pointer transition-colors focus:outline-none focus:border-[#4F7DF3] truncate';

  return (
    <div className="mb-4 space-y-2.5">
      {/* Dark navy bar */}
      <div className="bg-[#0B172B] border border-[#182946] rounded-xl p-2.5 shadow-xs">
        <div
          className={`flex flex-col ${
            compact ? 'md:flex-row md:flex-wrap' : 'lg:flex-row lg:items-center'
          } gap-2`}
        >
          {/* Search input */}
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-[#8DA2C0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => onChange({ ...filters, query: e.target.value })}
              placeholder="Rechercher date, module, AXU ou INTERNE..."
              aria-label="Rechercher dans l'historique"
              className="w-full h-9 pl-9 pr-8 text-xs bg-[#14233C] border border-[#24395B] rounded-lg text-white placeholder:text-[#8DA2C0] focus:outline-none focus:border-[#4F7DF3] transition-colors"
            />
            {filters.query && (
              <button
                type="button"
                onClick={() => onChange({ ...filters, query: '' })}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8DA2C0] hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 4 Dark dropdown filters */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <div className="relative min-w-[135px]">
              <select
                value={filters.moisNum}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    moisNum: e.target.value === 'ALL' ? 'ALL' : Number(e.target.value),
                  })
                }
                aria-label="Filtrer par mois"
                className={`${selectBaseClass} ${
                  filters.moisNum !== 'ALL'
                    ? 'bg-[#192D4E] border border-[#3B6FD9]'
                    : 'bg-[#14233C] border border-[#24395B] hover:bg-[#192B4A]'
                }`}
              >
                <option value="ALL" className="bg-[#0F1D33] text-white">
                  Tous les mois
                </option>
                {availableMonths.map((m) => (
                  <option key={m.moisNum} value={m.moisNum} className="bg-[#0F1D33] text-white">
                    {m.mois}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative min-w-[150px] sm:max-w-[190px]">
              <select
                value={filters.moduleCode}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    moduleCode: e.target.value as 'ALL' | ModuleCode,
                  })
                }
                aria-label="Filtrer par module"
                className={`${selectBaseClass} ${
                  filters.moduleCode !== 'ALL'
                    ? 'bg-[#192D4E] border border-[#3B6FD9]'
                    : 'bg-[#14233C] border border-[#24395B] hover:bg-[#192B4A]'
                }`}
              >
                <option value="ALL" className="bg-[#0F1D33] text-white">
                  Tous les modules
                </option>
                {modules.map((m) => (
                  <option key={m.code} value={m.code} className="bg-[#0F1D33] text-white">
                    {m.code} — {m.module}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative min-w-[140px]">
              <select
                value={filters.realisationType}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    realisationType: e.target.value as RealisationTypeFilter,
                  })
                }
                aria-label="Filtrer par réalisateur (Interne ou AXU)"
                className={`${selectBaseClass} ${
                  filters.realisationType !== 'ALL'
                    ? 'bg-[#192D4E] border border-[#3B6FD9]'
                    : 'bg-[#14233C] border border-[#24395B] hover:bg-[#192B4A]'
                }`}
              >
                <option value="ALL" className="bg-[#0F1D33] text-white">
                  Interne & AXU
                </option>
                <option value="interne" className="bg-[#0F1D33] text-white">
                  INTERNE
                </option>
                <option value="axu" className="bg-[#0F1D33] text-white">
                  AXU
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative min-w-[140px] sm:max-w-[180px]">
              <select
                value={filters.lieu}
                onChange={(e) => onChange({ ...filters, lieu: e.target.value })}
                aria-label="Filtrer par lieu"
                className={`${selectBaseClass} ${
                  filters.lieu !== 'ALL'
                    ? 'bg-[#192D4E] border border-[#3B6FD9]'
                    : 'bg-[#14233C] border border-[#24395B] hover:bg-[#192B4A]'
                }`}
              >
                <option value="ALL" className="bg-[#0F1D33] text-white">
                  Tous les lieux
                </option>
                {uniqueLieux.map((lieu) => (
                  <option key={lieu} value={lieu} className="bg-[#0F1D33] text-white">
                    {lieu}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative min-w-[160px]">
              <select
                value={filters.absentMode}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    absentMode: e.target.value as AbsentFilterMode,
                  })
                }
                aria-label="Filtrer par présence ou absence"
                className={`${selectBaseClass} ${
                  filters.absentMode !== 'ALL'
                    ? 'bg-[#192D4E] border border-[#3B6FD9]'
                    : 'bg-[#14233C] border border-[#24395B] hover:bg-[#192B4A]'
                }`}
              >
                <option value="ALL" className="bg-[#0F1D33] text-white">
                  Toutes les sessions
                </option>
                <option value="WITH_ABSENTS" className="bg-[#0F1D33] text-white">
                  Avec absents uniquement
                </option>
                <option value="NO_ABSENTS" className="bg-[#0F1D33] text-white">
                  100 % présents
                </option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-300 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Active filter chips & Tout effacer */}
      {isFiltered && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Filtres actifs</span>
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-xs font-medium max-w-[260px]"
              >
                <span className="truncate">{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onClear}
                  aria-label={`Retirer le filtre ${chip.label}`}
                  className="p-0.5 rounded-full hover:bg-[#DBEAFE] text-[#1D4ED8] transition-colors shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => onChange(DEFAULT_HISTORY_FILTERS)}
              className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline underline-offset-2 ml-1 transition-colors"
            >
              Tout effacer
            </button>
          </div>

          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            <strong className="text-[#0B172B]">{filteredCount}</strong> / {entries.length} session
            {entries.length > 1 ? 's' : ''}
          </span>
        </div>
      )}
    </div>
  );
};

