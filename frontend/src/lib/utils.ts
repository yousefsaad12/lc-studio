import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(0, 10);
}

export function formatMinutes(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  return `${min}m`;
}

export const STATUS_STYLES: Record<
  string,
  { label: string; dot: string; text: string; bg: string; border: string }
> = {
  SOLVED: {
    label: 'Completed',
    dot: 'bg-emerald-400',
    text: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/25',
  },
  NEEDS_REVIEW: {
    label: 'Revisit',
    dot: 'bg-amber-400',
    text: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/25',
  },
  IN_PROGRESS: {
    label: 'Unsolved',
    dot: 'bg-zinc-400',
    text: 'text-zinc-300',
    bg: 'bg-zinc-500/10',
    border: 'border-zinc-500/25',
  },
  FAILED: {
    label: 'Revisit',
    dot: 'bg-amber-400',
    text: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/25',
  },
  NOT_STARTED: {
    label: 'Unsolved',
    dot: 'bg-zinc-500',
    text: 'text-zinc-400',
    bg: 'bg-zinc-500/10',
    border: 'border-zinc-500/25',
  },
};

export const DIFFICULTY_STYLES: Record<string, { label: string; text: string }> = {
  EASY: { label: 'Easy', text: 'text-emerald-400' },
  MEDIUM: { label: 'Medium', text: 'text-amber-400' },
  HARD: { label: 'Hard', text: 'text-red-400' },
};

export const OUTCOME_STYLES: Record<string, { label: string; text: string; bg: string }> = {
  ACCEPTED: { label: 'AC', text: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  WRONG_ANSWER: { label: 'WA', text: 'text-red-400', bg: 'bg-red-500/10' },
  COULD_NOT_SOLVE: { label: 'CS', text: 'text-amber-400', bg: 'bg-amber-500/10' },
  TIME_LIMIT_EXCEEDED: { label: 'TLE', text: 'text-orange-400', bg: 'bg-orange-500/10' },
  PARTIAL: { label: 'Partial', text: 'text-zinc-300', bg: 'bg-zinc-500/15' },
};
