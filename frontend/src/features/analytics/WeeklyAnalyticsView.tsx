import * as React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lightbulb,
  ListChecks,
  MessageSquareText,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import { api, type WeeklyAnalyticsData } from '@/lib/api';
import {
  Button,
  Card,
  DifficultyText,
  EmptyState,
  OutcomeBadge,
  SelectInput,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

function formatWeekRange(weekStart: string, weekEnd: string): string {
  const s = new Date(`${weekStart}T00:00:00Z`);
  const e = new Date(`${weekEnd}T00:00:00Z`);
  const fmt = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return `${fmt.format(s)} – ${fmt.format(e)}, ${e.getUTCFullYear()}`;
}

function formatTotalDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function formatDeltaText(value: number | null, suffix = ''): string | null {
  if (value === null || value === 0) return null;
  const sign = value > 0 ? '+' : '';
  return `${sign}${value}${suffix} vs last week`;
}

function formatShortUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

interface WeeklyAnalyticsViewProps {
  weekStart?: string;
  onSelectWeek: (weekStart: string | undefined) => void;
}

export function WeeklyAnalyticsView({ weekStart, onSelectWeek }: WeeklyAnalyticsViewProps) {
  const queryClient = useQueryClient();
  const [innerTab, setInnerTab] = React.useState<'plan' | 'notes' | 'charts' | 'problems'>('plan');
  const [expandedNotes, setExpandedNotes] = React.useState<Record<number, boolean>>({});
  const [addingNote, setAddingNote] = React.useState(false);
  const [noteProblemId, setNoteProblemId] = React.useState<string>('');
  const [noteCategory, setNoteCategory] = React.useState<string>('MISTAKE');
  const [noteContent, setNoteContent] = React.useState<string>('');

  const { data, isLoading, error } = useQuery<WeeklyAnalyticsData>({
    queryKey: ['analytics-weekly', weekStart ?? 'current'],
    queryFn: () => api.getWeeklyAnalytics(weekStart),
  });

  const aiWeeklyMutation = useMutation({
    mutationFn: () =>
      api.triggerAIAnalysis({
        provider: 'gemini-cli',
        scope: 'WEEKLY_REVIEW',
        days: 7,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['weekly-reports'] });
      queryClient.invalidateQueries({ queryKey: ['ai-insights'] });
      queryClient.invalidateQueries({ queryKey: ['ai-runs'] });
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: (payload: { problemId: number; category: string; content: string }) =>
      api.createComment(payload),
    onSuccess: () => {
      setNoteContent('');
      setAddingNote(false);
      queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const scheduleRevisitMutation = useMutation({
    mutationFn: (payload: { problemId: number; days: number }) => api.scheduleReview(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
      queryClient.invalidateQueries({ queryKey: ['reviews'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  if (isLoading) {
    return (
      <div className="py-12 font-mono text-[13px] text-[#71717A]">
        Loading weekly analytics...
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        title="Weekly analytics unavailable"
        description={(error as Error)?.message || 'Failed to load weekly analytics.'}
      />
    );
  }

  const {
    week,
    availableWeeks,
    summary,
    previousWeek,
    dailyActivity,
    timePhases,
    gaps,
    practicePlan,
    weeklyNotes,
    problems,
  } = data;

  const mostRecentActiveWeek = availableWeeks.find((w) => w.attemptCount > 0);
  const dominantPhaseObj = timePhases.find((p) => p.phase === summary.dominantPhase);
  const topGapNames = gaps.topics.slice(0, 2).map((t) => t.name);
  const problemById = new Map(problems.map((p) => [p.id, p]));

  const openQuickNoteFor = (problemId?: number) => {
    const defaultId =
      problemId ??
      weeklyNotes.problemsMissingNotes[0]?.id ??
      problems[0]?.id;
    setNoteProblemId(defaultId ? String(defaultId) : '');
    setAddingNote(true);
    setInnerTab('notes');
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteProblemId || !noteContent.trim()) return;
    addNoteMutation.mutate({
      problemId: Number(noteProblemId),
      category: noteCategory,
      content: noteContent.trim(),
    });
  };

  return (
    <div className="space-y-6">
      {/* Week Picker Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#22242C] bg-[#0C0D10] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-[#262832] bg-[#060709]">
            <button
              type="button"
              onClick={() => onSelectWeek(week.prevWeekStart)}
              className="flex h-8 w-8 items-center justify-center text-[#A1A1AA] transition-colors hover:bg-[#14161C] hover:text-[#F4F4F5]"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 border-x border-[#262832] px-3 font-mono text-[12px] text-[#F4F4F5]">
              <Calendar className="h-3.5 w-3.5 text-[#5278E8]" />
              <span>{formatWeekRange(week.weekStart, week.weekEnd)}</span>
              {week.isCurrentWeek && (
                <span className="rounded bg-[#5278E8]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#7A9AF2]">
                  Current
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={!week.hasNextWeek}
              onClick={() => onSelectWeek(week.nextWeekStart)}
              className="flex h-8 w-8 items-center justify-center text-[#A1A1AA] transition-colors hover:bg-[#14161C] hover:text-[#F4F4F5] disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="Next week"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <SelectInput
            value={week.weekStart}
            onChange={(e) => onSelectWeek(e.target.value)}
            aria-label="Jump to week"
          >
            {availableWeeks.map((w) => (
              <option key={w.weekStart} value={w.weekStart}>
                {formatWeekRange(w.weekStart, w.weekEnd)} ({w.problemCount}{' '}
                {w.problemCount === 1 ? 'problem' : 'problems'})
              </option>
            ))}
          </SelectInput>

          {!week.isCurrentWeek && (
            <Button size="sm" variant="ghost" onClick={() => onSelectWeek(undefined)}>
              Back to This Week
            </Button>
          )}
        </div>

        <Button
          size="sm"
          variant="secondary"
          disabled={aiWeeklyMutation.isPending || summary.attemptCount === 0}
          onClick={() => aiWeeklyMutation.mutate()}
        >
          <Sparkles className="h-3.5 w-3.5 text-[#7A9AF2]" />
          {aiWeeklyMutation.isPending ? 'Generating AI Review...' : 'AI Weekly Review'}
        </Button>
      </div>

      {aiWeeklyMutation.isSuccess && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-300">
          <span>AI weekly review saved.</span>
          <Link to="/ai" className="inline-flex items-center gap-1 font-medium underline hover:text-emerald-200">
            Open AI Insights <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {aiWeeklyMutation.isError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-400">
          {(aiWeeklyMutation.error as Error).message}
        </div>
      )}

      {/* Empty Week */}
      {summary.attemptCount === 0 ? (
        <Card className="p-8">
          <EmptyState
            title={`No problems logged in ${formatWeekRange(week.weekStart, week.weekEnd)}`}
            description="Once you log attempts with dates this week, you'll see your weak topics, extracted notes, and next-week practice plan here."
            action={
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                {mostRecentActiveWeek && mostRecentActiveWeek.weekStart !== week.weekStart && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => onSelectWeek(mostRecentActiveWeek.weekStart)}
                  >
                    View Latest Active Week (
                    {formatWeekRange(mostRecentActiveWeek.weekStart, mostRecentActiveWeek.weekEnd)})
                  </Button>
                )}
                <Link to="/problems">
                  <Button size="sm" variant="secondary">
                    Browse Problems
                  </Button>
                </Link>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          {/* Plain-English Weekly Summary Banner */}
          <Card className="px-5 py-4">
            <p className="text-[14px] leading-relaxed text-[#D4D4D8]">
              This week you worked on{' '}
              <span className="font-semibold text-[#F4F4F5]">
                {summary.uniqueProblemCount}{' '}
                {summary.uniqueProblemCount === 1 ? 'problem' : 'problems'}
              </span>{' '}
              ({formatTotalDuration(summary.totalTimeMin)} total):{' '}
              <span className="font-semibold text-emerald-400">
                {summary.solvedProblemsCount} solved
              </span>
              {summary.revisitCount > 0 && (
                <>
                  {' '}and{' '}
                  <span className="font-semibold text-amber-400">
                    {summary.revisitCount} need another pass
                  </span>
                </>
              )}
              .
              {topGapNames.length > 0 && (
                <>
                  {' '}Biggest gap areas:{' '}
                  <span className="font-semibold text-[#F4F4F5]">{topGapNames.join(' & ')}</span>.
                </>
              )}
              {dominantPhaseObj && (
                <>
                  {' '}Most of your time went to{' '}
                  <span className="font-semibold text-[#7A9AF2]">
                    {dominantPhaseObj.phase} ({dominantPhaseObj.avgMin}m avg)
                  </span>
                  .
                </>
              )}
            </p>
          </Card>

          {/* 4 Clean Stat Cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card className="p-5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                Solved This Week
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-[26px] font-semibold tabular-nums text-[#F4F4F5]">
                  {summary.solvedProblemsCount}
                </span>
                <span className="font-mono text-[13px] text-[#71717A]">
                  / {summary.uniqueProblemCount} worked
                </span>
              </div>
              <div className="mt-1.5 text-[12px] text-[#8B8D98]">
                {summary.acRate !== null ? `${summary.acRate}% pass rate` : '—'}
                {formatDeltaText(previousWeek.deltas.attemptCount) && (
                  <span className="ml-2 text-[#71717A]">
                    · {formatDeltaText(previousWeek.deltas.attemptCount)}
                  </span>
                )}
              </div>
            </Card>

            <Card className="p-5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                Solved Solo
              </div>
              <div
                className={cn(
                  'mt-2 font-mono text-[26px] font-semibold tabular-nums',
                  summary.independentRate !== null && summary.independentRate < 65
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                )}
              >
                {summary.independentRate !== null ? `${summary.independentRate}%` : '—'}
              </div>
              <div className="mt-1.5 text-[12px] text-[#8B8D98]">
                {summary.assistedCount === 0
                  ? 'No hints or editorials used'
                  : `${summary.assistedCount} needed hints or editorial`}
              </div>
            </Card>

            <Card className="p-5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                Average Time
              </div>
              <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-[#F4F4F5]">
                {summary.avgTotalMin !== null ? `${summary.avgTotalMin}m` : '—'}
              </div>
              <div className="mt-1.5 text-[12px] text-[#8B8D98]">
                {formatTotalDuration(summary.totalTimeMin)} total
                {dominantPhaseObj && ` · ${dominantPhaseObj.phase} ${dominantPhaseObj.sharePct}%`}
              </div>
            </Card>

            <Card
              className="cursor-pointer p-5 hover:border-[#3A3E4E]"
            >
              <button
                type="button"
                onClick={() => setInnerTab('notes')}
                className="w-full text-left"
              >
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                  Notes &amp; Takeaways
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-mono text-[26px] font-semibold tabular-nums text-[#7A9AF2]">
                    {weeklyNotes.rememberPoints.length + weeklyNotes.trippedPoints.length}
                  </span>
                  <span className="font-mono text-[12px] text-[#71717A]">lessons</span>
                </div>
                <div className="mt-1.5 text-[12px] text-[#8B8D98]">
                  {weeklyNotes.trippedPoints.length} mistakes · {weeklyNotes.rememberPoints.length} rules to remember
                </div>
              </button>
            </Card>
          </div>

          {/* Focused Sub-Tabs */}
          <Card className="overflow-hidden">
            <Tabs
              value={innerTab}
              onValueChange={(v) => setInnerTab(v as typeof innerTab)}
            >
              <TabsList className="w-full px-5 pt-2">
                <TabsTrigger value="plan" className="flex items-center gap-2">
                  <Target className="h-3.5 w-3.5" />
                  Gaps &amp; Practice Plan
                </TabsTrigger>
                <TabsTrigger value="notes" className="flex items-center gap-2">
                  <MessageSquareText className="h-3.5 w-3.5" />
                  Notes &amp; Lessons ({weeklyNotes.totalNotes})
                </TabsTrigger>
                <TabsTrigger value="charts" className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5" />
                  Charts &amp; Time
                </TabsTrigger>
                <TabsTrigger value="problems" className="flex items-center gap-2">
                  <ListChecks className="h-3.5 w-3.5" />
                  Problems ({problems.length})
                </TabsTrigger>
              </TabsList>

              {/* TAB 1: GAPS & PRACTICE PLAN */}
              <TabsContent value="plan" className="p-6">
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                  {/* LEFT COLUMN: Your Gaps & Mistakes From Your Notes */}
                  <div className="space-y-6">
                    {/* Highlighted "Where You Tripped" straight from the user's own comments */}
                    {weeklyNotes.trippedPoints.length > 0 && (
                      <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.04] p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[#F4F4F5]">
                            <MessageSquareText className="h-4 w-4 text-amber-400" />
                            Where You Tripped (From Your Notes)
                          </h3>
                          <button
                            type="button"
                            onClick={() => setInnerTab('notes')}
                            className="font-mono text-[11px] text-[#7A9AF2] hover:underline"
                          >
                            All notes →
                          </button>
                        </div>
                        <ul className="space-y-2.5">
                          {weeklyNotes.trippedPoints.slice(0, 5).map((tp, i) => (
                            <li
                              key={`${tp.commentId}-${i}`}
                              className="rounded-lg border border-[#22242C] bg-[#08090B] px-3.5 py-2.5"
                            >
                              <p className="text-[13px] leading-relaxed text-[#E4E4E7]">{tp.text}</p>
                              <Link
                                to={`/problems/${tp.problemId}`}
                                className="mt-1 inline-block font-mono text-[11px] text-[#7A9AF2] hover:underline"
                              >
                                {tp.leetcodeNumber ? `#${tp.leetcodeNumber} ` : ''}
                                {tp.problemTitle}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Weak Topics */}
                    <div>
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[#F4F4F5]">
                          <AlertCircle className="h-4 w-4 text-amber-400" />
                          Topics That Gave You Trouble
                        </h3>
                        <span className="font-mono text-[11px] text-[#71717A]">
                          {gaps.topics.length} {gaps.topics.length === 1 ? 'topic' : 'topics'}
                        </span>
                      </div>

                      {gaps.topics.length === 0 ? (
                        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-4 py-3.5 text-[13px] text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          No weak topics this week — you handled every topic cleanly.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#1E2028] rounded-xl border border-[#22242C] bg-[#08090B]">
                          {gaps.topics.map((t) => {
                            const summaryParts: string[] = [];
                            if (t.failedCount > 0) summaryParts.push(`${t.failedCount}/${t.attemptCount} missed`);
                            if (t.assistedCount > 0) summaryParts.push(`${t.independentRate}% solo`);
                            if (t.avgTotalMin !== null) summaryParts.push(`${t.avgTotalMin}m avg`);
                            return (
                              <div key={t.slug} className="px-4 py-3.5">
                                <div className="flex items-center justify-between gap-3">
                                  <Link
                                    to={`/problems?topic=${encodeURIComponent(t.slug)}`}
                                    className="text-[14px] font-medium text-[#F4F4F5] hover:text-[#7A9AF2] hover:underline"
                                  >
                                    {t.name}
                                  </Link>
                                  <span
                                    className={cn(
                                      'rounded-md px-2 py-0.5 font-mono text-[10px] font-medium',
                                      t.severity === 'HIGH'
                                        ? 'bg-red-500/15 text-red-400'
                                        : 'bg-amber-500/15 text-amber-400'
                                    )}
                                  >
                                    {t.severity === 'HIGH' ? 'High Gap' : 'Needs Work'}
                                  </span>
                                </div>
                                <div className="mt-1 text-[12px] text-[#8B8D98]">
                                  {summaryParts.join(' · ')}
                                </div>
                                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#181A20]">
                                  <div
                                    className={cn(
                                      'h-full rounded-full',
                                      t.severity === 'HIGH' ? 'bg-red-400/80' : 'bg-amber-400/80'
                                    )}
                                    style={{ width: `${t.gapScore}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Key Timing / Habit Bottlenecks */}
                    {gaps.process.length > 0 && (
                      <div>
                        <h3 className="mb-3 text-[14px] font-semibold text-[#F4F4F5]">
                          Main Time &amp; Habit Bottlenecks
                        </h3>
                        <div className="space-y-2.5">
                          {gaps.process.slice(0, 2).map((pg) => (
                            <div
                              key={pg.key}
                              className="rounded-xl border border-[#22242C] bg-[#08090B] px-4 py-3.5"
                            >
                              <div className="text-[13px] font-medium text-[#F4F4F5]">{pg.title}</div>
                              <p className="mt-1 text-[12px] text-[#8B8D98]">{pg.evidence}</p>
                              <p className="mt-1.5 text-[12px] text-[#7A9AF2]">Tip: {pg.recommendation}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* RIGHT COLUMN: Concrete Next-Week Practice Plan */}
                  <div className="space-y-6">
                    {/* Step 1: Retry difficult problems from this week */}
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[#F4F4F5]">
                          <RotateCcw className="h-4 w-4 text-amber-400" />
                          1. Retry These Hard Problems First
                        </h3>
                        <Link
                          to="/revisits"
                          className="font-mono text-[11px] text-[#7A9AF2] hover:underline"
                        >
                          Open Revisit List →
                        </Link>
                      </div>

                      {practicePlan.revisitThisWeek.length === 0 ? (
                        <div className="rounded-xl border border-[#22242C] bg-[#08090B] px-4 py-3.5 text-[13px] text-[#8B8D98]">
                          Nothing needs a retry from this week. Great job!
                        </div>
                      ) : (
                        <div className="divide-y divide-[#1E2028] rounded-xl border border-[#22242C] bg-[#08090B]">
                          {practicePlan.revisitThisWeek.map((item) => {
                            const full = problemById.get(item.id);
                            const quickFacts: string[] = [];
                            if (full?.totalTimeMin !== null && full?.totalTimeMin !== undefined) {
                              quickFacts.push(`${full.totalTimeMin}m`);
                            }
                            if (full && full.submitCount > 1) quickFacts.push(`${full.submitCount} submits`);
                            if (full && !full.solvedIndependently) quickFacts.push('Needed help');
                            const isScheduling =
                              scheduleRevisitMutation.isPending &&
                              scheduleRevisitMutation.variables?.problemId === item.id;

                            return (
                              <div
                                key={item.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#121318]"
                              >
                                <Link to={`/problems/${item.id}`} className="group min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="truncate text-[13px] font-medium text-[#F4F4F5] group-hover:text-[#7A9AF2]">
                                      {item.leetcodeNumber ? `#${item.leetcodeNumber} ` : ''}
                                      {item.title}
                                    </span>
                                    <DifficultyText difficulty={item.difficulty} />
                                  </div>
                                  <div className="mt-1 text-[12px] text-[#8B8D98]">
                                    {item.action}
                                    {!item.retriedAndFixed && quickFacts.length > 0 && ` (${quickFacts.join(', ')})`}
                                  </div>
                                </Link>

                                <div className="flex shrink-0 items-center gap-1.5">
                                  {item.retriedAndFixed ? (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-400">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Retried &amp; Fixed
                                    </span>
                                  ) : item.nextReviewAt ? (
                                    <Link
                                      to="/revisits"
                                      className="inline-flex items-center gap-1 rounded-md border border-[#5278E8]/30 bg-[#5278E8]/10 px-2.5 py-1 font-mono text-[11px] text-[#7A9AF2] hover:bg-[#5278E8]/20"
                                      title="View in Revisit To-Do List"
                                    >
                                      <Calendar className="h-3 w-3" />
                                      {formatShortUtc(item.nextReviewAt)}
                                    </Link>
                                  ) : (
                                    <Button
                                      size="xs"
                                      variant="secondary"
                                      disabled={isScheduling}
                                      onClick={() =>
                                        scheduleRevisitMutation.mutate({ problemId: item.id, days: 7 })
                                      }
                                      title="Schedule revisit in 7 days"
                                    >
                                      <CalendarPlus className="h-3 w-3 text-[#7A9AF2]" />
                                      {isScheduling ? 'Saving...' : '+7d Revisit'}
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Step 2: Recommended new drills */}
                    <div>
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[#F4F4F5]">
                          <Target className="h-4 w-4 text-emerald-400" />
                          2. Next Problems to Practice Your Gaps
                        </h3>
                        <span className="font-mono text-[11px] text-[#71717A]">From your backlog</span>
                      </div>

                      {practicePlan.recommendedNext.length === 0 ? (
                        <div className="rounded-xl border border-[#22242C] bg-[#08090B] px-4 py-3.5 text-[13px] text-[#8B8D98]">
                          No unsolved backlog problems matched this week&apos;s topics.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#1E2028] rounded-xl border border-[#22242C] bg-[#08090B]">
                          {practicePlan.recommendedNext.slice(0, 5).map((rec) => {
                            const isScheduling =
                              scheduleRevisitMutation.isPending &&
                              scheduleRevisitMutation.variables?.problemId === rec.id;
                            return (
                              <div
                                key={rec.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#121318]"
                              >
                                <Link to={`/problems/${rec.id}`} className="group min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="truncate text-[13px] font-medium text-[#F4F4F5] group-hover:text-[#7A9AF2]">
                                      {rec.leetcodeNumber ? `#${rec.leetcodeNumber} ` : ''}
                                      {rec.title}
                                    </span>
                                    <DifficultyText difficulty={rec.difficulty} />
                                  </div>
                                  <div className="mt-1 text-[12px] text-[#8B8D98]">
                                    Targets:{' '}
                                    <span className="text-[#A1A1AA]">
                                      {rec.matchedGapTopics.join(', ')}
                                    </span>
                                  </div>
                                </Link>

                                <div className="flex shrink-0 items-center gap-1.5">
                                  {rec.nextReviewAt ? (
                                    <Link
                                      to="/revisits"
                                      className="inline-flex items-center gap-1 rounded-md border border-[#5278E8]/30 bg-[#5278E8]/10 px-2.5 py-1 font-mono text-[11px] text-[#7A9AF2] hover:bg-[#5278E8]/20"
                                    >
                                      <Calendar className="h-3 w-3" />
                                      {formatShortUtc(rec.nextReviewAt)}
                                    </Link>
                                  ) : (
                                    <Button
                                      size="xs"
                                      variant="ghost"
                                      disabled={isScheduling}
                                      onClick={() =>
                                        scheduleRevisitMutation.mutate({ problemId: rec.id, days: 7 })
                                      }
                                      title="Queue this drill for +7 days"
                                    >
                                      <CalendarPlus className="h-3 w-3" />
                                      {isScheduling ? '...' : '+7d'}
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* TAB 2: WEEKLY NOTES & LESSONS (HIGHLIGHTED COMMENT SECTION) */}
              <TabsContent value="notes" className="space-y-6 p-6">
                {/* Header & Quick Add Note */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#F4F4F5]">
                      Your Weekly Study Sheet
                    </h3>
                    <p className="text-[12px] text-[#8B8D98]">
                      Automatically pulled from your problem comments (Idea, Where I tripped, and Remember).
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      if (!addingNote) openQuickNoteFor();
                      else setAddingNote(false);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {addingNote ? 'Cancel' : 'Add Note'}
                  </Button>
                </div>

                {/* Inline Quick Add Note Box */}
                {addingNote && (
                  <form
                    onSubmit={handleSaveNote}
                    className="space-y-3 rounded-xl border border-[#5278E8]/40 bg-[#08090B] p-4"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <SelectInput
                        value={noteProblemId}
                        onChange={(e) => setNoteProblemId(e.target.value)}
                        className="min-w-[240px] flex-1"
                        aria-label="Select problem"
                      >
                        {problems.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.leetcodeNumber ? `#${p.leetcodeNumber} ` : ''}
                            {p.title}
                          </option>
                        ))}
                      </SelectInput>
                      <SelectInput
                        value={noteCategory}
                        onChange={(e) => setNoteCategory(e.target.value)}
                        aria-label="Note category"
                      >
                        <option value="MISTAKE">Where I Tripped (Mistake)</option>
                        <option value="INSIGHT">Key Lesson (Insight)</option>
                        <option value="APPROACH">Full Structured Note</option>
                        <option value="REVIEW">Review Takeaway</option>
                      </SelectInput>
                    </div>
                    <Textarea
                      rows={4}
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      placeholder={'Write what tripped you up or what to remember...\nTip: Headings like "Where I tripped:" and "Remember:" are automatically grouped into your study sheet.'}
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button type="button" size="sm" variant="ghost" onClick={() => setAddingNote(false)}>
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        variant="primary"
                        disabled={addNoteMutation.isPending || !noteContent.trim()}
                      >
                        {addNoteMutation.isPending ? 'Saving...' : 'Save Note'}
                      </Button>
                    </div>
                  </form>
                )}

                {/* Nudge for problems from this week missing real notes */}
                {weeklyNotes.problemsMissingNotes.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#262832] bg-[#121318] px-4 py-3">
                    <div className="text-[13px] text-[#D4D4D8]">
                      <span className="font-medium text-amber-400">Missing reflection notes:</span>{' '}
                      {weeklyNotes.problemsMissingNotes
                        .map((p) => `${p.leetcodeNumber ? `#${p.leetcodeNumber} ` : ''}${p.title}`)
                        .join(', ')}
                    </div>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => openQuickNoteFor(weeklyNotes.problemsMissingNotes[0].id)}
                    >
                      <Plus className="h-3 w-3" /> Write Note
                    </Button>
                  </div>
                )}

                {/* 2-Column Highlighted Cheat Sheet: Where I Tripped + Rules to Remember */}
                {(weeklyNotes.trippedPoints.length > 0 || weeklyNotes.rememberPoints.length > 0) && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    {/* Left: Where I Tripped */}
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.04] p-5">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="flex items-center gap-2 text-[14px] font-semibold text-amber-300">
                          <AlertCircle className="h-4 w-4" />
                          Where I Tripped This Week
                        </h4>
                        <span className="font-mono text-[11px] text-amber-400/80">
                          {weeklyNotes.trippedPoints.length}
                        </span>
                      </div>
                      {weeklyNotes.trippedPoints.length === 0 ? (
                        <p className="text-[13px] text-[#8B8D98]">
                          No &ldquo;Where I tripped&rdquo; notes logged yet this week.
                        </p>
                      ) : (
                        <ul className="space-y-3">
                          {weeklyNotes.trippedPoints.map((tp, idx) => (
                            <li
                              key={`${tp.commentId}-${idx}`}
                              className="rounded-lg border border-[#22242C] bg-[#08090B] p-3.5"
                            >
                              <p className="text-[13px] leading-relaxed text-[#E4E4E7]">{tp.text}</p>
                              <Link
                                to={`/problems/${tp.problemId}`}
                                className="mt-1.5 inline-block font-mono text-[11px] text-[#7A9AF2] hover:underline"
                              >
                                {tp.leetcodeNumber ? `#${tp.leetcodeNumber} ` : ''}
                                {tp.problemTitle}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Right: Key Rules to Remember */}
                    <div className="rounded-xl border border-[#5278E8]/30 bg-[#5278E8]/[0.05] p-5">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="flex items-center gap-2 text-[14px] font-semibold text-[#93B0FF]">
                          <BookmarkCheck className="h-4 w-4" />
                          Key Rules to Remember
                        </h4>
                        <span className="font-mono text-[11px] text-[#7A9AF2]">
                          {weeklyNotes.rememberPoints.length}
                        </span>
                      </div>
                      {weeklyNotes.rememberPoints.length === 0 ? (
                        <p className="text-[13px] text-[#8B8D98]">
                          Add a &ldquo;Remember:&rdquo; section in your problem comments to build your weekly cheat sheet.
                        </p>
                      ) : (
                        <ul className="space-y-3">
                          {weeklyNotes.rememberPoints.map((rp, idx) => (
                            <li
                              key={`${rp.commentId}-${idx}`}
                              className="rounded-lg border border-[#22242C] bg-[#08090B] p-3.5"
                            >
                              <p className="text-[13px] leading-relaxed text-[#E4E4E7]">{rp.text}</p>
                              <Link
                                to={`/problems/${rp.problemId}`}
                                className="mt-1.5 inline-block font-mono text-[11px] text-[#7A9AF2] hover:underline"
                              >
                                {rp.leetcodeNumber ? `#${rp.leetcodeNumber} ` : ''}
                                {rp.problemTitle}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                {/* Per-Problem Structured Note Cards */}
                <div className="space-y-3">
                  <h4 className="font-mono text-[12px] uppercase tracking-wider text-[#71717A]">
                    Problem Notes This Week ({weeklyNotes.entries.length})
                  </h4>

                  {weeklyNotes.entries.length === 0 ? (
                    <EmptyState
                      title="No detailed notes for this week yet"
                      description="Click 'Add Note' above or add comments on any problem page with Idea, Where I tripped, and Remember sections."
                    />
                  ) : (
                    <div className="space-y-4">
                      {weeklyNotes.entries.map((entry) => {
                        const isExpanded = !!expandedNotes[entry.commentId];
                        return (
                          <div
                            key={entry.commentId}
                            className="rounded-xl border border-[#22242C] bg-[#08090B] p-5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2028] pb-3">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <Link
                                  to={`/problems/${entry.problemId}`}
                                  className="text-[14px] font-semibold text-[#F4F4F5] hover:text-[#7A9AF2] hover:underline"
                                >
                                  {entry.leetcodeNumber ? `#${entry.leetcodeNumber} ` : ''}
                                  {entry.problemTitle}
                                </Link>
                                <DifficultyText difficulty={entry.difficulty} />
                                <OutcomeBadge outcome={entry.outcome} />
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="text-[12px] text-[#71717A]">
                                  {entry.topics.join(', ')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedNotes((prev) => ({
                                      ...prev,
                                      [entry.commentId]: !prev[entry.commentId],
                                    }))
                                  }
                                  className="font-mono text-[11px] text-[#7A9AF2] hover:underline"
                                >
                                  {isExpanded ? 'Hide full note' : 'Full note'}
                                </button>
                              </div>
                            </div>

                            {isExpanded ? (
                              <pre className="mt-3 whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-[#D4D4D8]">
                                {entry.rawContent}
                              </pre>
                            ) : (
                              <div className="mt-3.5 space-y-3">
                                {entry.idea && (
                                  <div className="flex gap-2.5">
                                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#7A9AF2]" />
                                    <div>
                                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                                        Core Idea
                                      </div>
                                      <p className="mt-0.5 text-[13px] leading-relaxed text-[#E4E4E7]">
                                        {entry.idea}
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {entry.keyFormula && (
                                  <div className="rounded-lg border border-[#1E2028] bg-[#0C0D10] px-3.5 py-2.5 font-mono text-[12px] text-[#93B0FF]">
                                    {entry.keyFormula}
                                  </div>
                                )}

                                {!entry.idea &&
                                  !entry.keyFormula &&
                                  entry.whereITripped.length === 0 &&
                                  entry.remember.length === 0 && (
                                    <p className="text-[13px] leading-relaxed text-[#D4D4D8]">
                                      {entry.rawContent}
                                    </p>
                                  )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* TAB 3: CHARTS & TIME */}
              <TabsContent value="charts" className="p-6">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-xl border border-[#22242C] bg-[#08090B] p-5">
                    <div className="mb-4">
                      <h3 className="text-[14px] font-semibold text-[#F4F4F5]">Daily Progress</h3>
                      <p className="text-[12px] text-[#71717A]">Problems attempted each day (Mon – Sun)</p>
                    </div>
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={dailyActivity}>
                          <CartesianGrid stroke="#1E1F25" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="day" stroke="#71717A" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis allowDecimals={false} stroke="#71717A" fontSize={12} tickLine={false} axisLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0C0D10',
                              borderColor: '#262832',
                              borderRadius: 8,
                              fontSize: 12,
                              fontFamily: 'JetBrains Mono',
                            }}
                          />
                          <Bar dataKey="independentAc" stackId="a" name="Solved Solo" fill="#34D399" />
                          <Bar dataKey="assistedAc" stackId="a" name="Solved w/ Help" fill="#5278E8" />
                          <Bar dataKey="failed" stackId="a" name="Missed / Retry" fill="#F87171" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#22242C] bg-[#08090B] p-5">
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        <h3 className="text-[14px] font-semibold text-[#F4F4F5]">Where Your Time Went</h3>
                        <p className="text-[12px] text-[#71717A]">
                          Average minutes per problem across each phase
                        </p>
                      </div>
                      <span className="font-mono text-[12px] text-[#A1A1AA]">
                        {formatTotalDuration(summary.totalTimeMin)} total
                      </span>
                    </div>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={timePhases}>
                          <CartesianGrid stroke="#1E1F25" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="phase" stroke="#71717A" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis stroke="#71717A" fontSize={12} tickLine={false} axisLine={false} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0C0D10',
                              borderColor: '#262832',
                              borderRadius: 8,
                              fontSize: 12,
                              fontFamily: 'JetBrains Mono',
                            }}
                          />
                          <Bar dataKey="avgMin" name="Avg Minutes" fill="#5278E8" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[#1E2028] pt-3">
                      {timePhases.map((tp) => (
                        <div key={tp.phase}>
                          <div className="text-[11px] text-[#71717A]">{tp.phase}</div>
                          <div className="font-mono text-[13px] font-medium tabular-nums text-[#F4F4F5]">
                            {tp.avgMin}m{' '}
                            <span className="text-[11px] text-[#71717A]">({tp.sharePct}%)</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* TAB 4: CLEAN PROBLEM LOG */}
              <TabsContent value="problems" className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#22242C] bg-[#08090B] font-mono text-[11px] uppercase text-[#71717A]">
                        <th className="px-6 py-3">Date</th>
                        <th className="px-4 py-3">Problem</th>
                        <th className="px-4 py-3">Difficulty</th>
                        <th className="px-4 py-3">Topics</th>
                        <th className="px-4 py-3">Result</th>
                        <th className="px-4 py-3">Solo</th>
                        <th className="px-6 py-3 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2028]">
                      {problems.map((p) => (
                        <tr key={p.id} className="transition-colors hover:bg-[#121318]">
                          <td className="px-6 py-3.5 font-mono text-[12px] tabular-nums text-[#71717A]">
                            {p.latestAttemptAt ? p.latestAttemptAt.slice(0, 10) : '—'}
                          </td>
                          <td className="px-4 py-3.5">
                            <Link
                              to={`/problems/${p.id}`}
                              className="text-[13px] font-medium text-[#F4F4F5] hover:text-[#7A9AF2] hover:underline"
                            >
                              {p.leetcodeNumber ? `#${p.leetcodeNumber} ` : ''}
                              {p.title}
                            </Link>
                          </td>
                          <td className="px-4 py-3.5">
                            <DifficultyText difficulty={p.difficulty} />
                          </td>
                          <td className="px-4 py-3.5 text-[12px] text-[#A1A1AA]">
                            {p.topics.map((t) => t.name).join(', ') || '—'}
                          </td>
                          <td className="px-4 py-3.5">
                            <OutcomeBadge outcome={p.latestOutcome} />
                          </td>
                          <td className="px-4 py-3.5 text-[12px]">
                            {p.solvedIndependently ? (
                              <span className="text-emerald-400">Yes</span>
                            ) : (
                              <span className="text-amber-400">With help</span>
                            )}
                          </td>
                          <td className="px-6 py-3.5 text-right">
                            <div className="font-mono text-[13px] tabular-nums text-[#F4F4F5]">
                              {p.totalTimeMin !== null ? `${p.totalTimeMin}m` : '—'}
                            </div>
                            {p.totalTimeMin !== null && (
                              <div className="font-mono text-[10px] text-[#71717A]">
                                {p.readingTimeMin ?? 0}r · {p.thinkingTimeMin ?? 0}t · {p.codingTimeMin ?? 0}c · {p.debugTimeMin ?? 0}d
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </TabsContent>
            </Tabs>
          </Card>
        </>
      )}
    </div>
  );
}
