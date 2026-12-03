import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarRange,
  Info,
  MessageSquare,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  Card,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { WeeklyAnalyticsView } from './WeeklyAnalyticsView';

export function AnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'all' ? 'all' : 'weekly';
  const weekParam = searchParams.get('week') || undefined;

  const setTab = (tab: 'weekly' | 'all') => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'weekly') {
      next.delete('tab');
    } else {
      next.set('tab', 'all');
    }
    setSearchParams(next, { replace: true });
  };

  const handleSelectWeek = (weekStart: string | undefined) => {
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    if (weekStart) {
      next.set('week', weekStart);
    } else {
      next.delete('week');
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="px-6 py-8 sm:px-10">
      {/* Clean Page Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mono text-[22px] font-semibold tracking-tight text-[#F4F4F5]">
            Analytics
          </h1>
          <p className="mt-1 text-[13px] text-[#8B8D98]">
            {activeTab === 'weekly'
              ? 'See how your week went, where you got stuck, and what to practice next.'
              : 'Long-term trends across all solved problems, topics, and notes.'}
          </p>
        </div>

        {/* Simple 2-option Segmented Toggle */}
        <div className="inline-flex rounded-lg border border-[#22242C] bg-[#0C0D10] p-1">
          <button
            type="button"
            onClick={() => setTab('weekly')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-mono text-[12px] transition-colors',
              activeTab === 'weekly'
                ? 'bg-[#F4F4F5] font-medium text-[#060709]'
                : 'text-[#8B8D98] hover:text-[#F4F4F5]'
            )}
          >
            <CalendarRange className="h-3.5 w-3.5" />
            Weekly
          </button>
          <button
            type="button"
            onClick={() => setTab('all')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-mono text-[12px] transition-colors',
              activeTab === 'all'
                ? 'bg-[#F4F4F5] font-medium text-[#060709]'
                : 'text-[#8B8D98] hover:text-[#F4F4F5]'
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            All Time
          </button>
        </div>
      </div>

      {activeTab === 'weekly' ? (
        <WeeklyAnalyticsView weekStart={weekParam} onSelectWeek={handleSelectWeek} />
      ) : (
        <AllTimeAnalyticsView />
      )}
    </div>
  );
}

function AllTimeAnalyticsView() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics'],
    queryFn: api.getAnalytics,
  });

  if (isLoading) {
    return <div className="py-12 font-mono text-[13px] text-[#71717A]">Loading all-time analytics...</div>;
  }

  if (error || !data) {
    return (
      <EmptyState
        title="Analytics unavailable"
        description={(error as Error)?.message || 'Failed to compute analytics.'}
      />
    );
  }

  const { overview, performance, byDifficulty, byTopic, activityByMonth, commentPatterns } = data;
  const tb = performance.timeBreakdown;

  const timePhaseData = [
    { phase: 'Reading', minutes: tb.avgReadingMin ?? 0 },
    { phase: 'Thinking', minutes: tb.avgThinkingMin ?? 0 },
    { phase: 'Coding', minutes: tb.avgCodingMin ?? 0 },
    { phase: 'Debug', minutes: tb.avgDebugMin ?? 0 },
  ];

  const weakTopicCount = byTopic.filter((t: any) => t.needsAttention).length;

  return (
    <div className="space-y-6">
      {/* 4 Clean Stat Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Overall Completion
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-[#F4F4F5]">
            {overview.completionPct}%
          </div>
          <div className="mt-1.5 text-[12px] text-[#8B8D98]">
            {overview.accepted} of {overview.totalProblems} problems passed
          </div>
        </Card>

        <Card className="p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Solved Solo
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-emerald-400">
            {performance.independentRate !== null ? `${performance.independentRate}%` : '—'}
          </div>
          <div className="mt-1.5 text-[12px] text-[#8B8D98]">
            1st-submit pass: {performance.firstSubmitSuccessRate ?? '—'}%
          </div>
        </Card>

        <Card className="p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Average Solve Time
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-[#F4F4F5]">
            {tb.avgTotalMin !== null ? `${tb.avgTotalMin}m` : '—'}
          </div>
          <div className="mt-1.5 text-[12px] text-[#8B8D98]">
            Thinking {tb.avgThinkingMin ?? '—'}m · Debug {tb.avgDebugMin ?? '—'}m
          </div>
        </Card>

        <Card className="p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
            Revisit Queue
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tabular-nums text-amber-400">
            {overview.needsReview}
          </div>
          <div className="mt-1.5 text-[12px] text-[#8B8D98]">
            {weakTopicCount} weak {weakTopicCount === 1 ? 'topic' : 'topics'} · {overview.totalComments} notes
          </div>
        </Card>
      </div>

      {/* Focused Sub-Tabs */}
      <Card className="overflow-hidden">
        <Tabs defaultValue="charts">
          <TabsList className="w-full px-5 pt-2">
            <TabsTrigger value="charts" className="flex items-center gap-2">
              <BarChart3 className="h-3.5 w-3.5" />
              Charts &amp; Activity
            </TabsTrigger>
            <TabsTrigger value="topics" className="flex items-center gap-2">
              <BookOpen className="h-3.5 w-3.5" />
              Topics ({byTopic.length})
            </TabsTrigger>
            <TabsTrigger value="mistakes" className="flex items-center gap-2">
              <MessageSquare className="h-3.5 w-3.5" />
              Recurring Mistakes ({commentPatterns.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: CHARTS */}
          <TabsContent value="charts" className="space-y-6 p-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-[#22242C] bg-[#08090B] p-5">
                <div className="mb-4">
                  <h3 className="text-[14px] font-semibold text-[#F4F4F5]">By Difficulty</h3>
                  <p className="text-[12px] text-[#71717A]">Total problems vs passed &amp; revisit</p>
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byDifficulty} barGap={6}>
                      <CartesianGrid stroke="#1E1F25" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="difficulty" stroke="#71717A" fontSize={12} tickLine={false} axisLine={false} />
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
                      <Bar dataKey="total" name="Total" fill="#292A30" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="accepted" name="Passed (AC)" fill="#5278E8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="needsReview" name="Needs Review" fill="#D97706" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-[#22242C] bg-[#08090B] p-5">
                <div className="mb-4">
                  <h3 className="text-[14px] font-semibold text-[#F4F4F5]">Average Time by Phase</h3>
                  <p className="text-[12px] text-[#71717A]">Across {overview.totalAttempts} recorded attempts</p>
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={timePhaseData}>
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
                      <Bar dataKey="minutes" name="Avg Minutes" fill="#5278E8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#22242C] bg-[#08090B] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#F4F4F5]">Monthly Activity</h3>
                  <p className="text-[12px] text-[#71717A]">Attempts with recorded dates over time</p>
                </div>
                {overview.undatedAttemptsCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#71717A]">
                    <Info className="h-3.5 w-3.5 text-[#5278E8]" />
                    {overview.datedAttemptsCount} dated ({overview.undatedAttemptsCount} undated excluded)
                  </span>
                )}
              </div>
              {activityByMonth.length === 0 ? (
                <EmptyState
                  title="No dated activity yet"
                  description="Record attempts with dates to visualize monthly consistency trends."
                />
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activityByMonth}>
                      <CartesianGrid stroke="#1E1F25" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" stroke="#71717A" fontSize={12} tickLine={false} axisLine={false} />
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
                      <Bar dataKey="accepted" name="Passed (AC)" fill="#34D399" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="independent" name="Solo" fill="#5278E8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="revisit" name="Missed" fill="#F87171" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </TabsContent>

          {/* TAB 2: TOPICS TABLE */}
          <TabsContent value="topics" className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#22242C] bg-[#08090B] font-mono text-[11px] uppercase text-[#71717A]">
                    <th className="px-6 py-3">Topic</th>
                    <th className="px-4 py-3">Solved</th>
                    <th className="px-4 py-3">Solo %</th>
                    <th className="px-4 py-3">Revisit</th>
                    <th className="px-4 py-3">Avg Time</th>
                    <th className="px-6 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2028]">
                  {byTopic.map((t: any) => (
                    <tr key={t.slug} className="transition-colors hover:bg-[#121318]">
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/problems?topic=${encodeURIComponent(t.slug)}`}
                          className="text-[13px] font-medium text-[#F4F4F5] hover:text-[#7A9AF2] hover:underline"
                        >
                          {t.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12px] tabular-nums text-[#A1A1AA]">
                        {t.accepted}/{t.total}{' '}
                        <span className="text-[#71717A]">({t.completionPct}%)</span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12px] tabular-nums">
                        <span
                          className={cn(
                            t.independentRate === null
                              ? 'text-[#71717A]'
                              : t.independentRate < 65
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          )}
                        >
                          {t.independentRate !== null ? `${t.independentRate}%` : '—'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12px] tabular-nums text-[#A1A1AA]">
                        {t.needsReview}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[12px] tabular-nums text-[#A1A1AA]">
                        {t.avgTotalTimeMin !== null ? `${t.avgTotalTimeMin}m` : '—'}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-[11px]">
                        {t.needsAttention ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-400">
                            <AlertTriangle className="h-3 w-3" /> Needs Practice
                          </span>
                        ) : (
                          <span className="text-[#71717A]">On Track</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* TAB 3: RECURRING MISTAKES */}
          <TabsContent value="mistakes" className="p-6">
            {commentPatterns.length === 0 ? (
              <EmptyState
                title="No recurring mistake patterns yet"
                description="Add reflection notes to your problems to surface repeated habits here."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {commentPatterns.map((cp: any) => (
                  <div key={cp.key} className="rounded-xl border border-[#22242C] bg-[#08090B] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-medium text-[#F4F4F5]">{cp.label}</span>
                      <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] text-amber-400">
                        {cp.count} notes
                      </span>
                    </div>
                    <div className="mt-3 space-y-2">
                      {cp.evidence.slice(0, 3).map((ev: any) => (
                        <Link
                          key={ev.commentId}
                          to={`/problems/${ev.problemId}`}
                          className="block rounded-lg border border-[#1E2028] bg-[#0C0D10] px-3 py-2 transition-colors hover:border-[#5278E8]"
                        >
                          <div className="font-mono text-[11px] text-[#7A9AF2]">{ev.problemTitle}</div>
                          <div className="mt-0.5 text-[12px] text-[#A1A1AA]">“{ev.excerpt}”</div>
                        </Link>
                      ))}
                    </div>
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
