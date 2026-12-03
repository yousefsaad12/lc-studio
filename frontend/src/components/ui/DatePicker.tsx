import * as React from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseIsoDate(iso: string | null | undefined): Date | null {
  if (!iso || iso === '—') return null;
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDisplay(d: Date): string {
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`;
}

export const DatePicker = React.memo(function DatePicker({
  value,
  onChange,
  placeholder = 'Pick date',
  compact = false,
  className,
}: {
  value: string | null | undefined;
  onChange: (isoDate: string | null) => void;
  placeholder?: string;
  compact?: boolean;
  className?: string;
}) {
  const selected = parseIsoDate(value);
  // Lazy-mount Radix Popover only after the user clicks the trigger button.
  // This avoids mounting 50 Popover/Popper provider trees on initial table render.
  const [activated, setActivated] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [viewDate, setViewDate] = React.useState<Date>(() => selected ?? new Date());

  React.useEffect(() => {
    if (selected) {
      setViewDate(new Date(selected.getFullYear(), selected.getMonth(), 1));
    }
  }, [value]);

  const triggerClass = cn(
    'relative z-10 inline-flex items-center gap-2 rounded-lg border font-mono transition-colors focus:border-[#5278E8] focus:outline-none',
    compact
      ? 'h-8 border-transparent bg-transparent px-2 text-[12px] text-[#A1A1AA] hover:border-[#262832] hover:bg-[#14161C] hover:text-[#F4F4F5]'
      : 'h-9 w-full justify-between border-[#262832] bg-[#060709] px-3 text-[12px] text-[#F4F4F5] hover:border-[#3A3E4E]',
    className
  );

  const triggerContent = (
    <span className="inline-flex items-center gap-1.5 truncate">
      <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-[#8B8D98]" />
      <span className={selected ? 'text-[#E4E4E7]' : 'text-[#8B8D98]'}>
        {selected ? formatDisplay(selected) : placeholder}
      </span>
    </span>
  );

  if (!activated) {
    return (
      <button
        type="button"
        onClick={() => {
          setActivated(true);
          setOpen(true);
        }}
        className={triggerClass}
      >
        {triggerContent}
      </button>
    );
  }

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<number | null> = [
    ...Array.from({ length: firstDayOfWeek }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const todayIso = toIsoDate(new Date());
  const selectedIso = selected ? toIsoDate(selected) : null;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className={triggerClass}>
          {triggerContent}
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          className="z-50 w-[272px] rounded-xl border border-[#262832] bg-[#0C0D10] p-3 text-[#F4F4F5] shadow-2xl focus:outline-none"
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#22242C] bg-[#12141A] text-[#A1A1AA] hover:border-[#343744] hover:text-[#F4F4F5]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="font-mono text-[12px] font-semibold text-[#F4F4F5]">
              {MONTHS[month]} {year}
            </div>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#22242C] bg-[#12141A] text-[#A1A1AA] hover:border-[#343744] hover:text-[#F4F4F5]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-1 grid grid-cols-7 text-center font-mono text-[10px] text-[#8B8D98]">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((day, idx) => {
              if (day === null) return <div key={`empty-${idx}`} className="h-8" />;
              const cellDate = new Date(year, month, day);
              const cellIso = toIsoDate(cellDate);
              const isSelected = cellIso === selectedIso;
              const isToday = cellIso === todayIso;

              return (
                <button
                  key={cellIso}
                  type="button"
                  onClick={() => {
                    onChange(cellIso);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-lg font-mono text-[12px] transition-colors',
                    isSelected
                      ? 'bg-[#F4F4F5] font-semibold text-[#060709]'
                      : isToday
                        ? 'border border-[#5278E8]/60 bg-[#5278E8]/15 text-[#93B4FF] hover:bg-[#5278E8]/25'
                        : 'text-[#D4D4D8] hover:bg-[#1B1D26] hover:text-white'
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#1E2028] pt-2.5">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="rounded-lg px-2 py-1 font-mono text-[11px] text-[#7A9AF2] hover:bg-[#161820]"
            >
              Today
            </button>
            {selected && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] text-[#A1A1AA] hover:bg-[#161820] hover:text-red-400"
              >
                <X className="h-3 w-3" /> Clear
              </button>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
});
