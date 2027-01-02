import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { DateRangeFilter } from '../../utils/listFilters';

interface DateRangePickerProps {
  value: DateRangeFilter;
  onChange: (next: DateRangeFilter) => void;
  className?: string;
  commitOnApply?: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const toYmd = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseYmd = (ymd: string): Date | null => {
  if (!ymd) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

const formatDisplayDate = (ymd: string): string => {
  const dt = parseYmd(ymd);
  if (!dt) return ymd;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
  });
};

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  className = '',
  commitOnApply = false,
}) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRangeFilter>(value);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeRange = commitOnApply ? draft : value;
  const isInvalidRange = Boolean(
    activeRange.from && activeRange.to && activeRange.from > activeRange.to,
  );

  const initialMonth = useMemo(() => {
    const base = parseYmd(value.from) || parseYmd(value.to) || new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  }, [value.from, value.to]);

  const [viewMonth, setViewMonth] = useState<Date>(initialMonth);

  useEffect(() => {
    if (open) {
      setDraft(value);
      setViewMonth(initialMonth);
    }
  }, [open, initialMonth, value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const hasRange = Boolean(value.from || value.to);

  const label = (() => {
    if (value.from && value.to) {
      return `${formatDisplayDate(value.from)} – ${formatDisplayDate(value.to)}`;
    }
    if (value.from) return `From ${formatDisplayDate(value.from)}`;
    if (value.to) return `Until ${formatDisplayDate(value.to)}`;
    return 'All Dates';
  })();

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ ymd: string; day: number } | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ ymd: toYmd(new Date(year, month, d)), day: d });
    }
    return cells;
  }, [viewMonth]);

  const updateRange = (next: DateRangeFilter) => {
    if (commitOnApply) {
      setDraft(next);
    } else {
      onChange(next);
    }
  };

  const handleDayClick = (ymd: string) => {
    if (!activeRange.from || (activeRange.from && activeRange.to)) {
      updateRange({ from: ymd, to: '' });
      return;
    }
    if (ymd < activeRange.from) {
      updateRange({ from: ymd, to: activeRange.from });
    } else {
      updateRange({ from: activeRange.from, to: ymd });
    }
  };

  const applyPreset = (preset: 'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'LAST_30' | 'FY') => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    switch (preset) {
      case 'ALL':
        onChange({ from: '', to: '' });
        setOpen(false);
        return;
      case 'TODAY': {
        const ymd = toYmd(today);
        onChange({ from: ymd, to: ymd });
        setOpen(false);
        return;
      }
      case 'WEEK': {
        const start = new Date(today);
        start.setDate(today.getDate() - today.getDay());
        onChange({ from: toYmd(start), to: toYmd(today) });
        setOpen(false);
        return;
      }
      case 'MONTH': {
        const start = new Date(today.getFullYear(), today.getMonth(), 1);
        onChange({ from: toYmd(start), to: toYmd(today) });
        setOpen(false);
        return;
      }
      case 'LAST_30': {
        const start = new Date(today);
        start.setDate(today.getDate() - 30);
        onChange({ from: toYmd(start), to: toYmd(today) });
        setOpen(false);
        return;
      }
      case 'FY': {
        const fyStartYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
        const start = new Date(fyStartYear, 3, 1);
        const end = new Date(fyStartYear + 1, 2, 31);
        onChange({ from: toYmd(start), to: toYmd(end) });
        setOpen(false);
        return;
      }
    }
  };

  const monthLabel = viewMonth.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="flex items-center">
        <button
          type="button"
          aria-label="Filter by date range"
          onClick={() => setOpen((prev) => !prev)}
          className={`h-9 w-full px-2.5 text-xs border rounded-xs inline-flex items-center justify-between gap-2 transition-colors ${
            hasRange
              ? 'bg-white border-slate-900 text-slate-950 font-medium'
              : 'bg-slate-50/70 border-slate-200 text-slate-800 hover:bg-white'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Calendar size={13} className="text-slate-500 shrink-0" />
            <span className="truncate">{label}</span>
          </span>
          {hasRange ? (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date range"
              onClick={(e) => {
                e.stopPropagation();
                onChange({ from: '', to: '' });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  onChange({ from: '', to: '' });
                }
              }}
              className="text-slate-400 hover:text-slate-900 shrink-0"
            >
              <X size={12} />
            </span>
          ) : (
            <ChevronDown size={13} className="text-slate-400 shrink-0" />
          )}
        </button>
      </div>

      {open && (
        <div className="absolute right-0 mt-1.5 w-80 bg-white border border-slate-200 rounded-xs shadow-lg z-40 p-3 space-y-3 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'ALL' as const, label: 'All Dates' },
              { id: 'TODAY' as const, label: 'Today' },
              { id: 'WEEK' as const, label: 'This Week' },
              { id: 'MONTH' as const, label: 'This Month' },
              { id: 'LAST_30' as const, label: 'Last 30d' },
              { id: 'FY' as const, label: 'This FY' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="px-2 py-1 text-[11px] font-medium border border-slate-200 rounded-xs bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-slate-700 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
                }
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-600"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-[11px] font-semibold text-slate-800">{monthLabel}</span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
                }
                className="p-1 rounded-xs hover:bg-slate-100 text-slate-600"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="text-[10px] font-mono text-slate-400 py-0.5">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5 text-center">
              {calendarDays.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-7" />;
                }
                const isStart = activeRange.from === cell.ymd;
                const isEnd = activeRange.to === cell.ymd;
                const inRange =
                  Boolean(activeRange.from && activeRange.to) &&
                  cell.ymd > activeRange.from &&
                  cell.ymd < activeRange.to;
                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    onClick={() => handleDayClick(cell.ymd)}
                    className={`h-7 text-[11px] font-mono rounded-xs transition-colors ${
                      isStart || isEnd
                        ? 'bg-slate-900 text-white font-semibold'
                        : inRange
                          ? 'bg-slate-200 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                From
              </label>
              <input
                type="date"
                value={activeRange.from}
                max={activeRange.to || undefined}
                onChange={(e) => updateRange({ ...activeRange, from: e.target.value })}
                className="w-full h-8 px-2 border border-slate-200 rounded-xs text-[11px] font-mono text-slate-800 focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-500 mb-1">
                To
              </label>
              <input
                type="date"
                value={activeRange.to}
                min={activeRange.from || undefined}
                onChange={(e) => updateRange({ ...activeRange, to: e.target.value })}
                className="w-full h-8 px-2 border border-slate-200 rounded-xs text-[11px] font-mono text-slate-800 focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          {isInvalidRange && (
            <div className="text-[11px] text-red-600 font-medium">
              From date cannot be later than To date.
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setDraft({ from: '', to: '' });
                onChange({ from: '', to: '' });
                setOpen(false);
              }}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-900"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={isInvalidRange}
              onClick={() => {
                if (isInvalidRange) return;
                if (commitOnApply) {
                  onChange(draft);
                }
                setOpen(false);
              }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-slate-900 text-white rounded-xs hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
