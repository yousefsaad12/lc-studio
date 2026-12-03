import * as React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  ExternalLink,
  Search,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  Button,
  DifficultyText,
  EmptyState,
  Input,
  OutcomeBadge,
  SelectInput,
} from '@/components/ui/primitives';
import { cn, formatMinutes } from '@/lib/utils';

function normalizeThreeWayStatus(status: string, needsReview: boolean): 'SOLVED' | 'NEEDS_REVIEW' | 'NOT_STARTED' {
  if (status === 'SOLVED' && !needsReview) return 'SOLVED';
  if (status === 'NEEDS_REVIEW' || status === 'FAILED' || needsReview) return 'NEEDS_REVIEW';
  return 'NOT_STARTED';
}

export function TopicsPage() {
  const queryClient = useQueryClient();
  const [openSlugs, setOpenSlugs] = React.useState<Set<string>>(() => new Set(['arrays-hashing']));
  const [search, setSearch] = React.useState('');
  const [difficulty, setDifficulty] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');

  const { data: topics, isLoading, error } = useQuery({
    queryKey: ['problems-by-topic'],
    queryFn: api.listProblemsByTopic,
  });

  const patchStatus = useMutation({
    mutationFn: ({ id, nextStatus }: { id: number; nextStatus: 'SOLVED' | 'NEEDS_REVIEW' | 'NOT_STARTED' }) =>
      api.updateProblem(id, {
        status: nextStatus,
        needsReview: nextStatus === 'NEEDS_REVIEW',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['problems-by-topic'] });
      queryClient.invalidateQueries({ queryKey: ['problems'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const toggleTopic = (slug: string) => {
    setOpenSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const filteredTopics = React.useMemo(() => {
    if (!topics) return [];
    const q = search.trim().toLowerCase();
    return topics
      .map((t: any) => {
        const filteredProblems = t.problems.filter((p: any) => {
          if (q && !p.title.toLowerCase().includes(q) && !t.name.toLowerCase().includes(q)) {
            return false;
          }
          if (difficulty && p.difficulty !== difficulty) return false;
          if (statusFilter) {
            const norm = normalizeThreeWayStatus(p.status, p.needsReview);
            if (norm !== statusFilter) return false;
          }
          return true;
        });
        return { ...t, filteredProblems };
      })
      .filter((t: any) => t.filteredProblems.length > 0);
  }, [topics, search, difficulty, statusFilter]);

  const totals = React.useMemo(() => {
    if (!topics) return { completed: 0, revisit: 0, unsolved: 0, total: 0 };
    const seen = new Map<number, string>();
    for (const t of topics) {
      for (const p of t.problems) {
        if (!seen.has(p.id)) {
          seen.set(p.id, normalizeThreeWayStatus(p.status, p.needsReview));
        }
      }
    }
    let completed = 0;
    let revisit = 0;
    let unsolved = 0;
    for (const st of seen.values()) {
      if (st === 'SOLVED') completed++;
      else if (st === 'NEEDS_REVIEW') revisit++;
      else unsolved++;
    }
    return { completed, revisit, unsolved, total: seen.size };
  }, [topics]);

  if (isLoading) {
    return (
      <div className="px-6 py-12 font-mono text-[13px] text-[#71717A] sm:px-10">
        Loading topic roadmap...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <EmptyState title="Failed to load topics" description={(error as Error).message} />
      </div>
    );
  }

  return (
    <div className="flex flex-col px-5 py-8 sm:px-10">
      {/* Header + 3-Way Progress Summary */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mono text-[24px] font-bold tracking-tight text-[#F4F4F5]">
            Topics Roadmap
          </h1>
          <p className="mt-1 text-[13px] text-[#8B8D98]">
            NeetCode-structured topic groups synced with your personal tracker. Click any topic to expand problems.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[12px]">
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-400">
            Completed: {totals.completed}
          </span>
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-amber-400">
            Revisit: {totals.revisit}
          </span>
          <span className="rounded-full border border-[#262832] bg-[#0C0D10] px-3 py-1 text-[#A1A1AA]">
            Unsolved: {totals.unsolved}
          </span>
        </div>
      </div>

      {/* Filter & Controls Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#22242C] bg-[#0C0D10] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topics or problems..."
              className="pl-8"
            />
          </div>
          <SelectInput value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value="">All Levels</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </SelectInput>
          <SelectInput value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All States</option>
            <option value="SOLVED">Completed</option>
            <option value="NEEDS_REVIEW">Revisit</option>
            <option value="NOT_STARTED">Unsolved</option>
          </SelectInput>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setOpenSlugs(new Set(filteredTopics.map((t: any) => t.slug)))}
          >
            Expand All
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpenSlugs(new Set())}>
            Collapse All
          </Button>
        </div>
      </div>

      {/* NeetCode-Style Collapsible Topic Accordions */}
      <div className="space-y-3">
        {filteredTopics.map((topic: any) => {
          const isOpen = openSlugs.has(topic.slug);
          const pct = topic.totalCount > 0 ? Math.round((topic.completedCount / topic.totalCount) * 100) : 0;

          return (
            <div
              key={topic.slug}
              className="overflow-hidden rounded-xl border border-[#22242C] bg-[#0C0D10] transition-colors hover:border-[#2E313D]"
            >
              {/* Accordion Header */}
              <button
                type="button"
                onClick={() => toggleTopic(topic.slug)}
                className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[#12141A]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ChevronRight
                    className={cn(
                      'h-4 w-4 shrink-0 text-[#71717A] transition-transform duration-200',
                      isOpen && 'rotate-90 text-[#F4F4F5]'
                    )}
                  />
                  <span className="truncate text-[15px] font-semibold text-[#F4F4F5]">
                    {topic.name}
                  </span>
                  {topic.revisitCount > 0 && (
                    <span className="hidden rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] text-amber-400 sm:inline-block">
                      {topic.revisitCount} revisit
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <span className="font-mono text-[12px] tabular-nums text-[#A1A1AA]">
                    {topic.completedCount}/{topic.totalCount}
                  </span>
                  <div className="h-2 w-36 overflow-hidden rounded-full bg-[#1C1E26] sm:w-56">
                    <motion.div
                      initial={false}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full bg-emerald-400"
                    />
                  </div>
                </div>
              </button>

              {/* Expanded Problems List */}
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden border-t border-[#1E2028]"
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#1E2028] bg-[#090A0D] font-mono text-[12px] uppercase tracking-wider text-[#71717A]">
                            <th className="w-40 px-5 py-3">Status</th>
                            <th className="px-4 py-3">Problem</th>
                            <th className="w-32 px-4 py-3">Difficulty</th>
                            <th className="w-24 px-4 py-3">Last</th>
                            <th className="w-24 px-4 py-3">Total</th>
                            <th className="px-4 py-3">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#181920]">
                          {topic.filteredProblems.map((p: any) => {
                            const normStatus = normalizeThreeWayStatus(p.status, p.needsReview);
                            const isSolved = normStatus === 'SOLVED';

                            return (
                              <tr
                                key={p.id}
                                className={cn(
                                  'relative h-12 transition-colors hover:bg-[#14161C]',
                                  isSolved &&
                                    'bg-emerald-500/[0.03] after:pointer-events-none after:absolute after:left-4 after:right-4 after:top-1/2 after:h-[1.5px] after:-translate-y-1/2 after:bg-emerald-400/45'
                                )}
                              >
                                <td className="px-5 py-2.5">
                                  <select
                                    aria-label={`Status for ${p.title}`}
                                    value={normStatus}
                                    onChange={(e) =>
                                      patchStatus.mutate({
                                        id: p.id,
                                        nextStatus: e.target.value as 'SOLVED' | 'NEEDS_REVIEW' | 'NOT_STARTED',
                                      })
                                    }
                                    className={cn(
                                      'relative z-10 h-8 rounded-full border px-3 font-mono text-[12px] font-medium focus:outline-none',
                                      normStatus === 'SOLVED'
                                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
                                        : normStatus === 'NEEDS_REVIEW'
                                          ? 'border-amber-500/35 bg-amber-500/15 text-amber-400'
                                          : 'border-[#262832] bg-[#0C0D10] text-[#A1A1AA]'
                                    )}
                                  >
                                    <option value="SOLVED" className="bg-[#0C0D10] text-emerald-400">
                                      Completed
                                    </option>
                                    <option value="NEEDS_REVIEW" className="bg-[#0C0D10] text-amber-400">
                                      Revisit
                                    </option>
                                    <option value="NOT_STARTED" className="bg-[#0C0D10] text-[#A1A1AA]">
                                      Unsolved
                                    </option>
                                  </select>
                                </td>
                                <td className="px-4 py-2.5">
                                  <div className="flex items-center gap-2">
                                    <Link
                                      to={`/problems/${p.id}`}
                                      className={cn(
                                        'text-[14px] font-medium hover:text-[#7A9AF2] hover:underline',
                                        isSolved ? 'text-[#8B8D98]' : 'text-[#F4F4F5]'
                                      )}
                                    >
                                      {p.title}
                                    </Link>
                                    {p.leetcodeUrl && (
                                      <a
                                        href={p.leetcodeUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="relative z-10 text-[#71717A] hover:text-[#F4F4F5]"
                                        title="Open on LeetCode"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                      </a>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-2.5">
                                  <DifficultyText difficulty={p.difficulty} />
                                </td>
                                <td className="px-4 py-2.5">
                                  <OutcomeBadge outcome={p.latestAttempt?.outcome} />
                                </td>
                                <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[#A1A1AA]">
                                  {formatMinutes(p.latestAttempt?.totalTimeMin)}
                                </td>
                                <td className="max-w-[280px] truncate px-4 py-2.5 text-[13px] text-[#8B8D98]">
                                  {p.latestComment?.content ?? '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}
