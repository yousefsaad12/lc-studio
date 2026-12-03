import * as React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Check, Cpu, Play, Sparkles, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, EmptyState, SelectInput } from '@/components/ui/primitives';
import { formatShortDate } from '@/lib/utils';

export function AIInsightsPage() {
  const queryClient = useQueryClient();
  const [scope, setScope] = React.useState('RECENT_COMMENTS');
  const [topic, setTopic] = React.useState('');
  const [filterState, setFilterState] = React.useState('');

  const { data: providersData } = useQuery({
    queryKey: ['ai-providers'],
    queryFn: api.getAIProviders,
  });

  const { data: topics } = useQuery({
    queryKey: ['topics'],
    queryFn: api.listTopics,
  });

  const { data: insights } = useQuery({
    queryKey: ['ai-insights', filterState],
    queryFn: () => api.listInsights(filterState ? { reviewState: filterState } : undefined),
  });

  const { data: runs } = useQuery({
    queryKey: ['ai-runs'],
    queryFn: api.listAIRuns,
  });

  const { data: weeklyReports } = useQuery({
    queryKey: ['weekly-reports'],
    queryFn: api.listWeeklyReports,
  });

  const analyzeMutation = useMutation({
    mutationFn: (overrideScope?: string) =>
      api.triggerAIAnalysis({
        provider: 'gemini-cli',
        scope: overrideScope ?? scope,
        ...(scope === 'TOPIC' && topic ? { topic } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-insights'] });
      queryClient.invalidateQueries({ queryKey: ['ai-runs'] });
      queryClient.invalidateQueries({ queryKey: ['weekly-reports'] });
      queryClient.invalidateQueries({ queryKey: ['graph'] });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, reviewState }: { id: number; reviewState: string }) =>
      api.reviewInsight(id, { reviewState }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-insights'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const geminiHealth = providersData?.health?.find((h: any) => h.providerId === 'gemini-cli');

  return (
    <div className="flex flex-col">
      {/* Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#292A30] bg-[#101114] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-[3px] border border-[#292A30] bg-[#15161A] px-2 py-1 font-mono text-[11px]">
            <Cpu className="h-3.5 w-3.5 text-[#5278E8]" />
            <span>Gemini CLI:</span>
            <span className={geminiHealth?.available ? 'text-emerald-400' : 'text-amber-400'}>
              {geminiHealth?.available ? `Ready (${geminiHealth.version ?? 'ok'})` : 'Not detected'}
            </span>
          </div>
          <SelectInput value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="RECENT_COMMENTS">Recent Comments</option>
            <option value="TOPIC">Specific Topic</option>
            <option value="FULL_HISTORY">Entire Learning History</option>
            <option value="WEEKLY_REVIEW">Weekly Learning Report</option>
          </SelectInput>
          {scope === 'TOPIC' && (
            <SelectInput value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="">Select topic...</option>
              {(topics ?? []).map((t) => (
                <option key={t.id} value={t.slug}>
                  {t.name}
                </option>
              ))}
            </SelectInput>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={analyzeMutation.isPending}
            onClick={() => analyzeMutation.mutate('WEEKLY_REVIEW')}
          >
            <Calendar className="h-3.5 w-3.5" /> Generate Weekly Report
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={analyzeMutation.isPending || (scope === 'TOPIC' && !topic)}
            onClick={() => analyzeMutation.mutate(undefined)}
          >
            <Play className="h-3.5 w-3.5" />
            {analyzeMutation.isPending ? 'Running Gemini CLI...' : 'Run Analysis'}
          </Button>
        </div>
      </div>

      {analyzeMutation.error && (
        <div className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 font-mono text-[11px] text-red-400">
          {(analyzeMutation.error as Error).message}
        </div>
      )}

      {/* Main Split: Proposed Insights + Weekly Reports / Run Log */}
      <div className="grid grid-cols-1 divide-y divide-[#292A30] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: Insights Review Queue */}
        <section className="lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#292A30] bg-[#101114] px-4 py-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[#5278E8]" />
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider">
                Extracted Learning Insights ({insights?.length ?? 0})
              </span>
            </div>
            <SelectInput
              value={filterState}
              onChange={(e) => setFilterState(e.target.value)}
              className="h-6 text-[11px]"
            >
              <option value="">All States</option>
              <option value="PENDING">Pending Review</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="REJECTED">Rejected</option>
            </SelectInput>
          </div>

          <div className="divide-y divide-[#1E1F25]">
            {!insights || insights.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No AI insights yet"
                  description="Run an analysis via Gemini CLI to extract recurring mistakes, patterns, and recommendations from your comments. All proposals require your approval."
                />
              </div>
            ) : (
              insights.map((ins) => (
                <div key={ins.id} className="px-4 py-3 hover:bg-[#15161A]/60">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-[10px]">
                      <span className="rounded-[2px] border border-[#292A30] bg-[#15161A] px-1.5 py-0.5 text-[#7A9AF2]">
                        {ins.category}
                      </span>
                      {ins.confidence !== null && (
                        <span className="text-[#71717A]">
                          {Math.round(ins.confidence * 100)}% conf
                        </span>
                      )}
                      {ins.problem && (
                        <Link
                          to={`/problems/${ins.problem.id}`}
                          className="text-[#A1A1AA] hover:text-[#F4F4F5] hover:underline"
                        >
                          {ins.problem.title}
                        </Link>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[#71717A]">{ins.reviewState}</span>
                  </div>
                  <div className="mt-1 text-[13px] font-medium text-[#F4F4F5]">{ins.title}</div>
                  <p className="mt-1 text-[12px] leading-relaxed text-[#A1A1AA]">{ins.description}</p>
                  {ins.reviewState === 'PENDING' && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <Button
                        size="xs"
                        variant="primary"
                        onClick={() => reviewMutation.mutate({ id: ins.id, reviewState: 'ACCEPTED' })}
                      >
                        <Check className="h-3 w-3" /> Accept
                      </Button>
                      <Button
                        size="xs"
                        variant="danger"
                        onClick={() => reviewMutation.mutate({ id: ins.id, reviewState: 'REJECTED' })}
                      >
                        <X className="h-3 w-3" /> Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Right: Weekly Reports + Run History */}
        <div className="lg:col-span-5 divide-y divide-[#292A30]">
          <section>
            <div className="border-b border-[#292A30] bg-[#101114] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider">
              Weekly AI Learning Reports ({weeklyReports?.length ?? 0})
            </div>
            <div className="divide-y divide-[#1E1F25]">
              {!weeklyReports || weeklyReports.length === 0 ? (
                <div className="px-4 py-6 font-mono text-[11px] text-[#71717A]">
                  No weekly reports generated yet. Click "Generate Weekly Report" to synthesize your recent attempts and notes.
                </div>
              ) : (
                weeklyReports.map((wr: any) => (
                  <div key={wr.id} className="space-y-2 px-4 py-3">
                    <div className="flex items-center justify-between font-mono text-[10px] text-[#71717A]">
                      <span>
                        {formatShortDate(wr.weekStart)} → {formatShortDate(wr.weekEnd)}
                      </span>
                      <span>Report #{wr.id}</span>
                    </div>
                    {wr.dataSufficiencyNote && (
                      <div className="rounded-[3px] border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-mono text-[10px] text-amber-400">
                        {wr.dataSufficiencyNote}
                      </div>
                    )}
                    <p className="text-[12px] text-[#E4E4E7]">{wr.summary}</p>
                    {wr.report?.sections && (
                      <div className="space-y-1.5 border-t border-[#1E1F25] pt-2 text-[11px] text-[#A1A1AA]">
                        {wr.report.sections.repeatedMistakes?.length > 0 && (
                          <div>
                            <span className="font-mono text-[10px] text-red-400">REPEATED MISTAKES: </span>
                            {wr.report.sections.repeatedMistakes.join(' · ')}
                          </div>
                        )}
                        {wr.report.sections.nextWeekFocus?.length > 0 && (
                          <div>
                            <span className="font-mono text-[10px] text-[#7A9AF2]">NEXT WEEK FOCUS: </span>
                            {wr.report.sections.nextWeekFocus.join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          <section>
            <div className="border-b border-[#292A30] bg-[#101114] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider">
              Analysis Run History ({runs?.length ?? 0})
            </div>
            <div className="divide-y divide-[#1E1F25]">
              {(runs ?? []).map((r: any) => (
                <div key={r.id} className="px-4 py-2 font-mono text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#F4F4F5]">
                      #{r.id} · {r.scope}
                    </span>
                    <span
                      className={
                        r.status === 'COMPLETED'
                          ? 'text-emerald-400'
                          : r.status === 'FAILED'
                            ? 'text-red-400'
                            : 'text-amber-400'
                      }
                    >
                      {r.status}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#71717A]">{r.promptSummary}</div>
                  {r.errorMessage && (
                    <div className="mt-0.5 text-[10px] text-red-400">{r.errorMessage}</div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
