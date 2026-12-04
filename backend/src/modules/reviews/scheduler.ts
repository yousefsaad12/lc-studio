import { addUtcDays, toIsoDate } from '../../lib/dates.js';

export const DEFAULT_MAX_DAILY_REVISITS = 2;

export interface SmartScheduleInput {
  difficulty: string;
  latestOutcome: string | null;
  solvedIndependently: boolean | null;
  readingTimeMin: number | null;
  thinkingTimeMin: number | null;
  codingTimeMin: number | null;
  debugTimeMin: number | null;
  totalTimeMin: number | null;
  submitCount: number | null;
  completedSoloCount: number;
}

export interface SmartScheduleRecommendation {
  days: number;
  baseDays: number;
  date: string; // YYYY-MM-DD
  shiftedDays: number;
  reason: string;
}

export function computeBaseRevisitDays(input: SmartScheduleInput): {
  baseDays: number;
  label: string;
} {
  const outcome = input.latestOutcome;

  if (outcome && outcome !== 'ACCEPTED') {
    return { baseDays: 2, label: `Failed (${outcome.replace(/_/g, ' ')})` };
  }

  if (input.solvedIndependently === false) {
    return { baseDays: 4, label: 'Solved with help' };
  }

  // Solo pass ladder: 7d -> 14d -> 30d
  const ladder = [7, 14, 30];
  const idx = Math.min(input.completedSoloCount, ladder.length - 1);
  return {
    baseDays: ladder[idx],
    label: idx === 0 ? '1st solo pass' : `Solo streak #${idx + 1}`,
  };
}

export function computeSmartSchedule(
  input: SmartScheduleInput,
  dailyLoad: Map<string, number>,
  options?: { now?: Date; maxPerDay?: number }
): SmartScheduleRecommendation {
  const now = options?.now ?? new Date();
  const maxPerDay = options?.maxPerDay ?? DEFAULT_MAX_DAILY_REVISITS;

  const { baseDays, label } = computeBaseRevisitDays(input);
  let targetDays = baseDays;
  const notes: string[] = [label];

  const frictionTriggers: string[] = [];
  if (input.thinkingTimeMin !== null && input.thinkingTimeMin >= 25) {
    frictionTriggers.push(`${input.thinkingTimeMin}m think`);
  }
  if (input.debugTimeMin !== null && input.debugTimeMin >= 15) {
    frictionTriggers.push(`${input.debugTimeMin}m debug`);
  }
  if (input.codingTimeMin !== null && input.codingTimeMin >= 20) {
    frictionTriggers.push(`${input.codingTimeMin}m coding`);
  }
  if (input.readingTimeMin !== null && input.readingTimeMin >= 10) {
    frictionTriggers.push(`${input.readingTimeMin}m reading`);
  }
  if (
    frictionTriggers.length === 0 &&
    input.totalTimeMin !== null &&
    input.totalTimeMin >= 45
  ) {
    frictionTriggers.push(`${input.totalTimeMin}m total`);
  }
  if (input.submitCount !== null && input.submitCount >= 3) {
    frictionTriggers.push(`${input.submitCount} submits`);
  }
  if (input.difficulty === 'HARD') {
    frictionTriggers.push('Hard');
  }

  const isQuickEasy =
    input.difficulty === 'EASY' &&
    input.latestOutcome === 'ACCEPTED' &&
    input.solvedIndependently !== false &&
    frictionTriggers.length === 0 &&
    input.totalTimeMin !== null &&
    input.totalTimeMin <= 15;

  if (frictionTriggers.length > 0 && targetDays > 1) {
    const pullDays = frictionTriggers.length >= 2 && targetDays >= 4 ? 2 : 1;
    targetDays = Math.max(1, targetDays - pullDays);
    notes.push(`${frictionTriggers.slice(0, 3).join(', ')} (-${pullDays}d)`);
  } else if (isQuickEasy) {
    targetDays += 2;
    notes.push('quick Easy (+2d)');
  }

  // Daily cap: slide forward until a day has < maxPerDay scheduled
  let chosenDays = targetDays;
  let chosenDate = toIsoDate(addUtcDays(now, chosenDays));
  while ((dailyLoad.get(chosenDate) ?? 0) >= maxPerDay && chosenDays < targetDays + 45) {
    chosenDays += 1;
    chosenDate = toIsoDate(addUtcDays(now, chosenDays));
  }

  const shiftedDays = chosenDays - targetDays;
  if (shiftedDays > 0) {
    notes.push(`shifted +${shiftedDays}d (max ${maxPerDay}/day)`);
  }

  return {
    days: chosenDays,
    baseDays,
    date: chosenDate,
    shiftedDays,
    reason: notes.join(' · '),
  };
}
