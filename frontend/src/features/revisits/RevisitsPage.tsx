import * as React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  ListTodo,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { api, type RevisitQueueItem } from '@/lib/api';
import {
  Button,
  Card,
  DifficultyText,
  EmptyState,
  Input,
  OutcomeBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/primitives';
import { DatePicker } from '@/components/ui/DatePicker';
import { cn } from '@/lib/utils';

function formatShortDateUtc(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

function formatDueBadge(daysFromToday: number | null, nextReviewAt: string | null): { label: string; cls: string } {
  if (daysFromToday === null || !nextReviewAt) {
    return { label: 'Unscheduled', cls: 'bg-[#181A20] text-[#8B8D98]' };
  }
  if (daysFromToday < 0) {
    return {
      label: `Overdue ${Math.abs(daysFromToday)}d`,
      cls: 'bg-red-500/15 text-red-400',
    };
  }
  if (daysFromToday === 0) {
    return {
      label: 'Due Today',
      cls: 'bg-amber-500/15 text-amber-400',
    };
  }
  if (daysFromToday === 1) {
    return {
      label: `Tomorrow · ${formatShortDateUtc(nextReviewAt)}`,
      cls: 'bg-[#5278E8]/15 text-[#7A9AF2]',
    };
  }
  return {
    label: `In ${daysFromToday}d · ${formatShortDateUtc(nextReviewAt)}`,
    cls: 'bg-[#181A20] text-[#A1A1AA]',
  };
}

export function RevisitsPage() {
  const queryClient = useQueryClient();
  const [checkingOffId, setCheckingOffId] = React.useState<number | null>(null);
  const [checkOffNote, setCheckOffNote] = React.useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['reviews'],
    queryFn: api.listReviews,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['reviews'] });
    queryClient.invalidateQueries({ queryKey: ['analytics-weekly'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['problems'] });
  };

  const scheduleMutation = useMutation({
    mutationFn: (payload: {
      problemId: number;
      mode?: 'manual' | 'smart';
      days?: number;
      scheduledFor?: string | null;
    }) => api.scheduleReview(payload),
    onSuccess: invalidateAll,
  });

  const scheduleAllMutation = useMutation({
    mutationFn: () => api.scheduleAllReviews(2),
    onSuccess: invalidateAll,
  });

  const completeMutation = useMutation({
    mutationFn: (payload: {
      problemId: number;
      result: 'SOLVED_SOLO' | 'SOLVED_ASSISTED' | 'STILL_STRUGGLED';
      rescheduleDays?: number;
      notes?: string;
    }) => api.completeReview(payload),
    onSuccess: () => {
      setCheckingOffId(null);
      setCheckOffNote('');
      invalidateAll();
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (problemId: number) => api.dismissReview(problemId),
    onSuccess: invalidateAll,
  });

  const handleScheduleAllUnscheduled = () => {
    if (!data || data.unscheduled.length === 0) return;
    scheduleAllMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="px-6 py-12 font-mono text-[13px] text-[#71717A] sm:px-10">
        Loading revisit to-do list...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="px-6 py-8 sm:px-10">
        <EmptyState
          title="Unable to load revisit list"
          description={(error as Error)?.message || 'Failed to fetch scheduled revisits.'}
        />
      </div>
    );
  }

  const { dueNow, upcoming, unscheduled, completed, counts } = data;

  const renderCheckOffDrawer = (item: RevisitQueueItem) => {
    if (checkingOffId !== item.id) return null;
    return (
      <div className="mt-3 rounded-lg border border-[#262832] bg-[#060709] p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="font-mono text-[11px] text-[#A1A1AA]">
            How did your retry go?
          </span>
          <button
            type="button"
            onClick={() => {
              setCheckingOffId(null);
              setCheckOffNote('');
            }}
            className="text-[#71717A] hover:text-[#F4F4F5]"
            aria-label="Cancel check-off"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <Input
          value={checkOffNote}
          onChange={(e) => setCheckOffNote(e.target.value)}
          placeholder="Optional quick note (what clicked or what still tripped you)..."
          className="mb-3"
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={completeMutation.isPending}
            onClick={() =>
              completeMutation.mutate({
                problemId: item.id,
                result: 'SOLVED_SOLO',
                notes: checkOffNote.trim() || undefined,
              })
            }
            className="border-emerald-500/40 bg-emerald-600 hover:bg-emerald-500"
          >
            <Check className="h-3.5 w-3.5" />
            Solved Solo — Clear
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={completeMutation.isPending}
            onClick={() =>
              completeMutation.mutate({
                problemId: item.id,
                result: 'SOLVED_ASSISTED',
                notes: checkOffNote.trim() || undefined,
              })
            }
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#7A9AF2]" />
            Solved w/ Help (Smart Retry)
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={completeMutation.isPending}
            onClick={() =>
              completeMutation.mutate({
                problemId: item.id,
                result: 'STILL_STRUGGLED',
                notes: checkOffNote.trim() || undefined,
              })
            }
          >
            <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
            Still Stuck (Smart Retry)
          </Button>
        </div>
      </div>
    );
  };

  const renderQueueRow = (item: RevisitQueueItem, mode: 'due' | 'unscheduled' | 'upcoming') => {
    const dueBadge = formatDueBadge(item.daysFromToday, item.nextReviewAt);
    const isBusy =
      (scheduleMutation.isPending && scheduleMutation.variables?.problemId === item.id) ||
      (dismissMutation.isPending && dismissMutation.variables === item.id);

    return (
      <div key={item.id} className="px-5 py-4 transition-colors hover:bg-[#121318]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* Problem Info */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/problems/${item.id}`}
                className="text-[14px] font-medium text-[#F4F4F5] hover:text-[#7A9AF2] hover:underline"
              >
                {item.leetcodeNumber ? `#${item.leetcodeNumber} ` : ''}
                {item.title}
              </Link>
              <DifficultyText difficulty={item.difficulty} />
              {item.latestAttempt && <OutcomeBadge outcome={item.latestAttempt.outcome} />}
              <span className={cn('rounded-md px-2 py-0.5 font-mono text-[10px] font-medium', dueBadge.cls)}>
                {dueBadge.label}
              </span>
              {item.leetcodeUrl && (
                <a
                  href={item.leetcodeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#71717A] hover:text-[#F4F4F5]"
                  title="Open on LeetCode"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#8B8D98]">
              {item.topics.length > 0 && (
                <span>{item.topics.map((t) => t.name).join(', ')}</span>
              )}
              {item.lastAttemptedAt && (
                <span className="font-mono text-[11px] text-[#71717A]">
                  Last tried {formatShortDateUtc(item.lastAttemptedAt)}
                </span>
              )}
              {item.latestAttempt?.totalTimeMin != null && (
                <span className="font-mono text-[11px] text-[#71717A]">
                  {item.latestAttempt.totalTimeMin}m
                </span>
              )}
            </div>

            {mode === 'unscheduled' && item.recommended && (
              <p className="mt-1.5 font-mono text-[11px] text-[#7A9AF2]">
                Smart suggestion: +{item.recommended.days}d ({formatShortDateUtc(item.recommended.date)}) — {item.recommended.reason}
              </p>
            )}

            {item.latestComment && item.latestComment.content.trim().length >= 8 && (
              <p className="mt-1 line-clamp-1 text-[12px] text-[#71717A]">
                Note: {item.latestComment.content.replace(/\s+/g, ' ').slice(0, 130)}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {mode !== 'unscheduled' && (
              <Button
                size="xs"
                variant={mode === 'due' ? 'cta' : 'secondary'}
                onClick={() => {
                  setCheckingOffId(checkingOffId === item.id ? null : item.id);
                  setCheckOffNote('');
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {mode === 'due' ? 'Check Off' : 'Try Early'}
              </Button>
            )}

            {item.recommended && (
              <Button
                size="xs"
                variant={mode === 'unscheduled' ? 'primary' : 'secondary'}
                disabled={isBusy}
                onClick={() => scheduleMutation.mutate({ problemId: item.id, mode: 'smart' })}
                title={item.recommended.reason}
              >
                <Sparkles className="h-3 w-3" />
                Smart (+{item.recommended.days}d)
              </Button>
            )}

            <Button
              size="xs"
              variant="secondary"
              disabled={isBusy}
              onClick={() => scheduleMutation.mutate({ problemId: item.id, days: 7 })}
              title="Schedule revisit in 7 days"
            >
              +7d
            </Button>

            <DatePicker
              compact
              value={item.nextReviewAt ? item.nextReviewAt.slice(0, 10) : null}
              placeholder="Pick date"
              onChange={(iso) => {
                if (iso) {
                  scheduleMutation.mutate({ problemId: item.id, scheduledFor: iso });
                }
              }}
              className="border border-[#262832] bg-[#060709]"
            />

            {mode === 'unscheduled' && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  setCheckingOffId(checkingOffId === item.id ? null : item.id);
                  setCheckOffNote('');
                }}
                title="Mark solved now"
              >
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              </Button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => dismissMutation.mutate(item.id)}
              className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#181A20] hover:text-red-400"
              title="Remove from revisit queue"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {renderCheckOffDrawer(item)}
      </div>
    );
  };

  return (
    <div className="px-6 py-8 sm:px-10">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mono text-[22px] font-semibold tracking-tight text-[#F4F4F5]">
            Revisit To-Do List
          </h1>
          <p className="mt-1 text-[13px] text-[#8B8D98]">
            Schedule failed or tricky problems to try again in 7 days, then check them off once you solve them solo.
          </p>
        </div>

        <Link to="/analytics">
          <Button size="sm" variant="secondary">
            View Weekly Analytics
          </Button>
        </Link>
      </div>

      {/* 4 Clean Stat Cards */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Due Today
          </div>
          <div
            className={cn(
              'mt-2 font-mono text-[26px] font-semibold tabular-nums',
              counts.dueNow > 0 ? 'text-amber-400' : 'text-emerald-400'
            )}
          >
            {counts.dueNow}
          </div>
          <div className="mt-1 text-[12px] text-[#8B8D98]">
            {counts.dueNow === 0 ? 'All caught up today' : 'Ready to retry now'}
          </div>
        </Card>

        <Card className="p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Scheduled Upcoming
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-[#7A9AF2]">
            {counts.upcoming}
          </div>
          <div className="mt-1 text-[12px] text-[#8B8D98]">
            Waiting on future retry dates
          </div>
        </Card>

        <Card className="p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Needs Scheduling
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-[#F4F4F5]">
            {counts.unscheduled}
          </div>
          <div className="mt-1 text-[12px] text-[#8B8D98]">
            Flagged without a retry date
          </div>
        </Card>

        <Card className="p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Completed Revisits
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-emerald-400">
            {counts.completed}
          </div>
          <div className="mt-1 text-[12px] text-[#8B8D98]">
            Retries logged &amp; tracked
          </div>
        </Card>
      </div>

      {/* Main Tabbed To-Do Queue */}
      <Card className="overflow-hidden">
        <Tabs defaultValue="todo">
          <TabsList className="w-full px-5 pt-2">
            <TabsTrigger value="todo" className="flex items-center gap-2">
              <ListTodo className="h-3.5 w-3.5" />
              To Do ({counts.dueNow + counts.unscheduled})
            </TabsTrigger>
            <TabsTrigger value="upcoming" className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5" />
              Upcoming ({counts.upcoming})
            </TabsTrigger>
            <TabsTrigger value="completed" className="flex items-center gap-2">
              <History className="h-3.5 w-3.5" />
              Completed ({counts.completed})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: DUE NOW + NEEDS SCHEDULING */}
          <TabsContent value="todo" className="divide-y divide-[#22242C]">
            {/* Due Today / Overdue Section */}
            <div>
              <div className="flex items-center justify-between bg-[#08090B] px-5 py-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#F4F4F5]">
                    Due Today &amp; Overdue ({dueNow.length})
                  </span>
                </div>
                <span className="text-[12px] text-[#71717A]">
                  Try solving cold without looking at notes first
                </span>
              </div>

              {dueNow.length === 0 ? (
                <div className="px-5 py-6 text-[13px] text-[#8B8D98]">
                  Nothing is due today. Schedule any flagged problem below for +7 days or check Upcoming.
                </div>
              ) : (
                <div className="divide-y divide-[#1E2028]">
                  {dueNow.map((item) => renderQueueRow(item, 'due'))}
                </div>
              )}
            </div>

            {/* Needs Scheduling Section */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#08090B] px-5 py-3">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-3.5 w-3.5 text-[#7A9AF2]" />
                  <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#F4F4F5]">
                    Needs Scheduling ({unscheduled.length})
                  </span>
                </div>
                {unscheduled.length > 1 && (
                  <Button
                    size="xs"
                    variant="primary"
                    disabled={scheduleAllMutation.isPending}
                    onClick={handleScheduleAllUnscheduled}
                  >
                    <Sparkles className="h-3 w-3" />
                    {scheduleAllMutation.isPending
                      ? 'Scheduling...'
                      : `Smart Schedule All (max 2/day)`}
                  </Button>
                )}
              </div>

              {unscheduled.length === 0 ? (
                <div className="px-5 py-6 text-[13px] text-[#8B8D98]">
                  Every flagged problem has a revisit date scheduled.
                </div>
              ) : (
                <div className="divide-y divide-[#1E2028]">
                  {unscheduled.map((item) => renderQueueRow(item, 'unscheduled'))}
                </div>
              )}
            </div>
          </TabsContent>

          {/* TAB 2: UPCOMING */}
          <TabsContent value="upcoming">
            {upcoming.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No upcoming revisits scheduled"
                  description="Pick +7d (or any date) on a failed or revisit-flagged problem to queue it here."
                />
              </div>
            ) : (
              <div className="divide-y divide-[#1E2028]">
                {upcoming.map((item) => renderQueueRow(item, 'upcoming'))}
              </div>
            )}
          </TabsContent>

          {/* TAB 3: COMPLETED */}
          <TabsContent value="completed">
            {completed.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No completed revisits yet"
                  description="When you check off a scheduled revisit, your history and notes will show up here."
                />
              </div>
            ) : (
              <div className="divide-y divide-[#1E2028]">
                {completed.map((rev) => (
                  <div key={rev.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        <Link
                          to={`/problems/${rev.problem.id}`}
                          className="text-[14px] font-medium text-[#F4F4F5] hover:text-[#7A9AF2] hover:underline"
                        >
                          {rev.problem.leetcodeNumber ? `#${rev.problem.leetcodeNumber} ` : ''}
                          {rev.problem.title}
                        </Link>
                        <DifficultyText difficulty={rev.problem.difficulty} />
                        {rev.outcome && (
                          <span
                            className={cn(
                              'rounded-md px-2 py-0.5 font-mono text-[10px]',
                              rev.outcome.toLowerCase().includes('solo')
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-amber-500/15 text-amber-400'
                            )}
                          >
                            {rev.outcome}
                          </span>
                        )}
                      </div>
                      {rev.notes && (
                        <p className="mt-1.5 pl-6 text-[12px] text-[#A1A1AA]">{rev.notes}</p>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[#71717A]">
                      {formatShortDateUtc(rev.completedAt ?? rev.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}
