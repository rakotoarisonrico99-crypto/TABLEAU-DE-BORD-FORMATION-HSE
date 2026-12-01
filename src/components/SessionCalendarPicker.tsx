import React, { useState, useEffect, useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  FRENCH_MONTHS,
  formatIsoDateLocal,
  parseIsoDateLocal,
} from '../utils/dateHelper';

interface SessionCalendarPickerProps {
  dateDebut: string;
  dateFin: string;
  daysCount: number;
  formattedDates: string;
  attendanceColumns: string[];
  onChangeStartDate: (newStartIso: string) => void;
  onChangeEndDate: (newEndIso: string) => void;
  onChangeDaysMode?: (newDaysCount: 1 | 2) => void;
  onChangeFormattedDatesText?: (newDatesText: string) => void;
}

const WEEKDAY_LABELS = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

export const SessionCalendarPicker: React.FC<SessionCalendarPickerProps> = ({
  dateDebut,
  dateFin,
  daysCount,
  formattedDates,
  attendanceColumns,
  onChangeStartDate,
  onChangeEndDate,
  onChangeDaysMode,
  onChangeFormattedDatesText,
}) => {
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const parsedStart = parseIsoDateLocal(dateDebut) || new Date();
  const [viewYear, setViewYear] = useState<number>(parsedStart.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(parsedStart.getMonth());

  // Sync displayed calendar month when dateDebut changes
  useEffect(() => {
    const d = parseIsoDateLocal(dateDebut);
    if (d) {
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  }, [dateDebut]);

  // Close calendar popover on outside click
  useEffect(() => {
    if (!isCalendarOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsCalendarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCalendarOpen]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectCalendarDay = (iso: string) => {
    onChangeStartDate(iso);
    setIsCalendarOpen(false);
  };

  // Build 42-cell (6-week, Monday-first) calendar matrix for viewYear / viewMonth
  const firstOfMonth = new Date(viewYear, viewMonth, 1, 12, 0, 0);
  const mondayBasedWeekday = (firstOfMonth.getDay() + 6) % 7; // 0 = Monday .. 6 = Sunday
  const gridStartDate = new Date(viewYear, viewMonth, 1 - mondayBasedWeekday, 12, 0, 0);

  const calendarCells: Array<{
    iso: string;
    dayNum: number;
    inCurrentMonth: boolean;
  }> = [];

  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStartDate.getTime());
    cellDate.setDate(gridStartDate.getDate() + i);
    calendarCells.push({
      iso: formatIsoDateLocal(cellDate),
      dayNum: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === viewMonth,
    });
  }

  const todayIso = formatIsoDateLocal(new Date());
  const isTwoOrMoreDays = daysCount >= 2;

  return (
    <div ref={containerRef} className="relative">
      {/* Header row with label + 1j / 2j automatic duration switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5 text-[#1e3a5f]" />
          <span>Dates de la session (Calendrier automatique)</span>
        </label>

        {onChangeDaysMode && (
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => onChangeDaysMode(1)}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                !isTwoOrMoreDays
                  ? 'bg-[#1e3a5f] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1 journée
            </button>
            <button
              type="button"
              onClick={() => onChangeDaysMode(2)}
              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                isTwoOrMoreDays
                  ? 'bg-[#1e3a5f] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              2 journées
            </button>
          </div>
        )}
      </div>

      {/* Date Picker Box */}
      <div className="p-3.5 bg-slate-50/80 border border-slate-200 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {!isTwoOrMoreDays ? (
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Date de la session (1 journée)
              </label>
              <input
                type="date"
                value={dateDebut}
                onChange={(e) => {
                  if (e.target.value) {
                    onChangeStartDate(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-[#1e3a5f] focus:border-[#1e3a5f]"
              />
            </div>
          ) : (
            <>
              <div className="flex-1 min-w-[160px]">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Jour 1 (Début)
                </label>
                <input
                  type="date"
                  value={dateDebut}
                  onChange={(e) => {
                    if (e.target.value) {
                      onChangeStartDate(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-[#1e3a5f] focus:border-[#1e3a5f]"
                />
              </div>

              <div className="flex-1 min-w-[160px]">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Jour 2 (Fin auto +1j)
                </label>
                <input
                  type="date"
                  value={dateFin}
                  min={dateDebut}
                  onChange={(e) => {
                    if (e.target.value) {
                      onChangeEndDate(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 focus:ring-1 focus:ring-[#1e3a5f] focus:border-[#1e3a5f]"
                />
              </div>
            </>
          )}

          <div className="self-end">
            <button
              type="button"
              onClick={() => setIsCalendarOpen((o) => !o)}
              className="px-3.5 py-2 text-xs font-bold text-[#1e3a5f] bg-white hover:bg-blue-50 border border-slate-200 hover:border-[#1e3a5f] rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
              title="Ouvrir le calendrier interactif"
            >
              <Calendar className="w-3.5 h-3.5 text-[#0e7490]" />
              <span>Calendrier</span>
            </button>
          </div>
        </div>

        {/* Synchronized Report & Fiche de Présence Preview Pill Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 text-[11px]">
          <div className="flex items-center gap-2 text-slate-700 flex-1 min-w-[240px]">
            <span className="text-slate-500 shrink-0 whitespace-nowrap">Formulation rapport & fiche :</span>
            {onChangeFormattedDatesText ? (
              <input
                type="text"
                value={formattedDates}
                onChange={(e) => onChangeFormattedDatesText(e.target.value)}
                placeholder="Ex : 15 et 16 octobre 2026"
                className="w-full max-w-[240px] px-2.5 py-1 bg-white border border-slate-200 rounded-md text-xs font-bold text-[#1e3a5f] focus:ring-1 focus:ring-[#1e3a5f]"
              />
            ) : (
              <strong className="text-[#1e3a5f]">{formattedDates}</strong>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-slate-500 whitespace-nowrap">Colonnes présence :</span>
            {attendanceColumns.map((col) => (
              <span
                key={col}
                className="px-2 py-0.5 rounded-md bg-[#1e3a5f]/10 text-[#1e3a5f] font-mono font-bold text-[10.5px]"
              >
                {col}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive French Calendar Popover */}
      {isCalendarOpen && (
        <div className="mt-2 p-3.5 bg-white border border-slate-300 rounded-xl shadow-lg z-30">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
              title="Mois précédent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wide text-[#1e3a5f]">
                {FRENCH_MONTHS[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={() => handleSelectCalendarDay(todayIso)}
                className="px-2 py-0.5 text-[10.5px] font-semibold text-[#0e7490] bg-teal-50 hover:bg-teal-100 rounded border border-teal-200 transition-colors cursor-pointer"
              >
                Aujourd'hui
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                title="Mois suivant"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsCalendarOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {WEEKDAY_LABELS.map((wd) => (
              <div
                key={wd}
                className="text-[10.5px] font-bold uppercase text-slate-400 py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar days grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarCells.map((cell) => {
              const isStart = cell.iso === dateDebut;
              const isEnd = isTwoOrMoreDays && cell.iso === dateFin;
              const isInRange =
                isTwoOrMoreDays && cell.iso > dateDebut && cell.iso < dateFin;
              const isToday = cell.iso === todayIso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectCalendarDay(cell.iso)}
                  className={`relative py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex flex-col items-center justify-center ${
                    isStart
                      ? 'bg-[#1e3a5f] text-white font-bold shadow-xs'
                      : isEnd
                      ? 'bg-[#0e7490] text-white font-bold shadow-xs'
                      : isInRange
                      ? 'bg-blue-100 text-[#1e3a5f] font-bold'
                      : cell.inCurrentMonth
                      ? 'text-slate-800 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-slate-50'
                  } ${isToday && !isStart && !isEnd ? 'ring-1 ring-[#0e7490]' : ''}`}
                >
                  <span>{cell.dayNum}</span>
                  {(isStart || isEnd) && (
                    <span className="text-[8.5px] leading-none uppercase opacity-90 mt-0.5">
                      {isStart ? 'J1' : 'J2'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500 mt-2.5 text-center">
            {isTwoOrMoreDays
              ? 'Cliquez sur le 1er jour : le 2e jour et les colonnes de présence s’ajustent automatiquement.'
              : 'Cliquez sur une date : le rapport et la colonne de présence s’ajustent automatiquement.'}
          </p>
        </div>
      )}
    </div>
  );
};
