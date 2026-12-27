import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { AnimatePresence } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { api, type CompanySummary, type ProblemListItem } from '@/lib/api';
import {
  Button,
  EmptyState,
  Input,
  Modal,
  SelectInput,
} from '@/components/ui/primitives';
import { DatePicker } from '@/components/ui/DatePicker';
import { cn, formatMinutes, formatShortDate } from '@/lib/utils';
import {
  ExpandedProblemRow,
  LazyTopicCell,
  normalizeThreeWayStatus,
} from '@/features/problems/ExpandedProblemRow';

function formatFrequency(value: number | null | undefined) {
  if (value === null || value === undefined) return '—';
  return `${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1)}%`;
}

function InlineCommentCell({
  value,
  onCommit,
}: {
  value: string;
  onCommit: (next: string) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(value);

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        title={value || 'Click to add note'}
        className="relative z-10 block w-full rounded-lg px-2 py-1 text-left text-[13px] leading-snug text-[#A1A1AA] transition-colors hover:bg-[#161820] hover:text-[#F4F4F5]"
      >
        {value ? (
          <span className="line-clamp-2 whitespace-normal break-words">{value}</span>
        ) : (
          <span className="text-[#52525B]">Click to add note...</span>
        )}
      </button>
    );
  }

  const commit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed !== value.trim()) onCommit(trimmed);
  };

  return (
    <textarea
      autoFocus
      rows={2}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          commit();
        }
        if (e.key === 'Escape') {
          setDraft(value);
          setEditing(false);
        }
      }}
      className="relative z-20 w-full min-w-[220px] rounded-lg border border-[#5278E8] bg-[#060709] p-2 text-[13px] text-[#F4F4F5] focus:outline-none"
    />
  );
}

function SortIcon({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }) {
  if (!active) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
  return dir === 'asc' ? (
    <ArrowUp className="h-3 w-3 text-[#5278E8]" />
  ) : (
    <ArrowDown className="h-3 w-3 text-[#5278E8]" />
  );
}

function CompanyCard({
  company,
  active,
  onSelect,
}: {
  company: CompanySummary;
  active: boolean;
  onSelect: () => void;
}) {
  const pct =
    company.problemCount > 0 ? Math.round((company.solvedCount / company.problemCount) * 100) : 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'w-full rounded-xl border px-4 py-3 text-left transition-colors',
        active
          ? 'border-[#3A3E4E] bg-[#161820]'
          : 'border-[#22242C] bg-[#0C0D10] hover:border-[#2E313D] hover:bg-[#12141A]'
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[14px] font-semibold text-[#F4F4F5]">{company.name}</div>
          <div className="mt-1 font-mono text-[11px] text-[#8B8D98]">
            {company.problemCount} problems
          </div>
        </div>
        <span className="font-mono text-[12px] tabular-nums text-[#A1A1AA]">
          {company.solvedCount}/{company.problemCount}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1C1E26]">
        <div className="h-full rounded-full bg-emerald-400" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]">
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-400">
          {company.solvedCount} solved
        </span>
        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-400">
          {company.needsReviewCount} revisit
        </span>
        <span className="rounded-full border border-[#262832] bg-[#0C0D10] px-2 py-0.5 text-[#A1A1AA]">
          {company.notStartedCount} unsolved
        </span>
      </div>
    </button>
  );
}

export function CompaniesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const companySlug = searchParams.get('company') ?? '';
  const search = searchParams.get('search') ?? '';
  const difficulty = searchParams.get('difficulty') ?? '';
  const status = searchParams.get('status') ?? '';
  const topic = searchParams.get('topic') ?? '';
  const independent = searchParams.get('independent') ?? '';
  const sortByParam = searchParams.get('sortBy') ?? '';
  const sortDirParam = searchParams.get('sortDir');
  const page = Number.parseInt(searchParams.get('page') ?? '1', 10) || 1;
  const pageSize = Number.parseInt(searchParams.get('pageSize') ?? '25', 10) || 25;

  const [searchDraft, setSearchDraft] = React.useState(search);
  const [selectedIds, setSelectedIds] = React.useState<Set<number>>(new Set());
  const [expandedIds, setExpandedIds] = React.useState<Set<number>>(new Set());
  const [importOpen, setImportOpen] = React.useState(false);
  const [importCompany, setImportCompany] = React.useState('IBM');
  const [importFile, setImportFile] = React.useState<File | null>(null);
  const [importResult, setImportResult] = React.useState<string | null>(null);

  const setParam = React.useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      if (!('page' in patch) && !('company' in patch && Object.keys(patch).length === 1)) {
        if (!('page' in patch)) next.set('page', '1');
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  React.useEffect(() => {
    setSearchDraft(search);
  }, [search]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      if (searchDraft !== search) setParam({ search: searchDraft.trim() || undefined });
    }, 220);
    return () => clearTimeout(t);
  }, [searchDraft, search, setParam]);

  const { data: companies, isLoading: companiesLoading } = useQuery({
    queryKey: ['companies'],
    queryFn: api.listCompanies,
  });

  const { data: topicsData } = useQuery({
    queryKey: ['topics'],
    queryFn: api.listTopics,
    staleTime: 5 * 60_000,
  });

  const selectedCompany =
    companies?.find((c) => c.slug === companySlug) ??
    companies?.find((c) => c.slug === 'ibm') ??
    companies?.[0] ??
    null;

  React.useEffect(() => {
    if (!companySlug && selectedCompany) {
      setParam({ company: selectedCompany.slug, page: '1' });
    }
  }, [companySlug, selectedCompany, setParam]);

  const defaultSortBy = selectedCompany?.slug === 'unknown' ? 'title' : 'frequency';
  const sortBy = sortByParam || defaultSortBy;
  const sortDir = (sortDirParam === 'asc' || sortDirParam === 'desc'
    ? sortDirParam
    : sortBy === 'frequency'
      ? 'desc'
      : 'asc') as 'asc' | 'desc';

  const { data, isLoading } = useQuery({
    queryKey: [
      'company-problems',
      selectedCompany?.slug,
      { search, difficulty, status, topic, independent, sortBy, sortDir, page, pageSize },
    ],
    queryFn: () =>
      api.listCompanyProblems(selectedCompany!.slug, {
        search,
        difficulty,
        status,
        topic,
        independent,
        sortBy,
        sortDir,
        page,
        pageSize,
      }),
    enabled: Boolean(selectedCompany?.slug),
    placeholderData: keepPreviousData,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['company-problems'] });
    queryClient.invalidateQueries({ queryKey: ['companies'] });
    queryClient.invalidateQueries({ queryKey: ['problems'] });
    queryClient.invalidateQueries({ queryKey: ['problems-by-topic'], refetchType: 'none' });
    queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'none' });
    queryClient.invalidateQueries({ queryKey: ['analytics'], refetchType: 'none' });
    queryClient.invalidateQueries({ queryKey: ['problem'], refetchType: 'none' });
  };

  const inlinePatchMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) =>
      api.updateProblem(id, payload),
    onSettled: invalidateAll,
  });

  const inlineAttemptMutation = useMutation({
    mutationFn: ({ problemId, payload }: { problemId: number; payload: Record<string, unknown> }) =>
      api.upsertLatestAttempt(problemId, payload),
    onSettled: invalidateAll,
  });

  const inlineCommentMutation = useMutation({
    mutationFn: async ({
      problemId,
      commentId,
      content,
    }: {
      problemId: number;
      commentId: number | null;
      content: string;
    }) => {
      if (!content) return null;
      if (commentId) return api.updateComment(commentId, { content });
      return api.createComment({ problemId, category: 'APPROACH', content });
    },
    onSuccess: invalidateAll,
  });

  const fullRecordMutation = useMutation({
    mutationFn: async ({
      problemId,
      commentId,
      hasAttemptInput,
      problemPatch,
      attemptPatch,
      commentText,
    }: {
      problemId: number;
      commentId: number | null;
      hasAttemptInput: boolean;
      problemPatch: Record<string, unknown>;
      attemptPatch: Record<string, unknown>;
      commentText: string | null;
    }) => {
      await api.updateProblem(problemId, problemPatch);
      if (hasAttemptInput) {
        await api.upsertLatestAttempt(problemId, attemptPatch);
      }
      if (commentText !== null && commentText.length > 0) {
        if (commentId) {
          await api.updateComment(commentId, { content: commentText });
        } else {
          await api.createComment({ problemId, category: 'APPROACH', content: commentText });
        }
      }
    },
    onSuccess: invalidateAll,
  });

  const bulkMutation = useMutation({
    mutationFn: api.bulkUpdateProblems,
    onSuccess: () => {
      setSelectedIds(new Set());
      invalidateAll();
    },
  });

  const importMutation = useMutation({
    mutationFn: () =>
      api.importCompanyCsv({
        companyName: importCompany.trim() || 'IBM',
        file: importFile,
        bundled: !importFile,
      }),
    onSuccess: (result) => {
      setImportResult(
        `${result.company.name}: ${result.totalRows} rows · ${result.matchedCount} matched · ${result.createdCount} created · ${result.linkedCount} newly linked`
      );
      setImportFile(null);
      invalidateAll();
      setParam({ company: result.company.slug });
    },
  });

  const items = data?.items ?? [];
  const pagination = data?.pagination;

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setParam({ sortBy: field, sortDir: sortDir === 'asc' ? 'desc' : 'asc' });
    } else {
      setParam({
        sortBy: field,
        sortDir: field === 'frequency' ? 'desc' : 'asc',
      });
    }
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    if (selectedIds.size === items.length && items.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)));
    }
  };

  const columns = React.useMemo<ColumnDef<ProblemListItem>[]>(
    () => [
      {
        id: 'select',
        size: 64,
        enableResizing: false,
        header: () => (
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              aria-label="Select all visible problems"
              checked={items.length > 0 && selectedIds.size === items.length}
              onChange={toggleAllVisible}
              className="h-3.5 w-3.5 rounded border-[#292A30] bg-[#060709] accent-[#5278E8]"
            />
          </div>
        ),
        cell: ({ row }) => {
          const isOpen = expandedIds.has(row.original.id);
          return (
            <div className="relative z-10 flex items-center gap-1.5">
              <input
                type="checkbox"
                aria-label={`Select ${row.original.title}`}
                checked={selectedIds.has(row.original.id)}
                onChange={() => toggleRow(row.original.id)}
                className="h-3.5 w-3.5 rounded border-[#292A30] bg-[#060709] accent-[#5278E8]"
              />
              <button
                type="button"
                onClick={() => toggleExpand(row.original.id)}
                title={isOpen ? 'Collapse details' : 'Expand full problem details'}
                className="flex h-6 w-6 items-center justify-center rounded-md text-[#71717A] transition-colors hover:bg-[#1C1E26] hover:text-[#F4F4F5]"
              >
                <ChevronRight
                  className={cn('h-4 w-4 transition-transform duration-150', isOpen && 'rotate-90 text-[#F4F4F5]')}
                />
              </button>
            </div>
          );
        },
      },
      {
        id: 'title',
        accessorKey: 'title',
        size: 320,
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort('title')}
            className="flex items-center gap-1 font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA] hover:text-[#F4F4F5]"
          >
            Problem
            <SortIcon active={sortBy === 'title'} dir={sortDir} />
          </button>
        ),
        cell: ({ row }) => {
          const p = row.original;
          const isSolved = normalizeThreeWayStatus(p.status, p.needsReview) === 'SOLVED';
          return (
            <div className="group/title flex items-center gap-2 min-w-0">
              <Link
                to={`/problems/${p.id}`}
                className={cn(
                  'truncate text-[14px] font-medium hover:text-[#7A9AF2] hover:underline',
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
                  title="Open on LeetCode"
                  className="relative z-10 shrink-0 text-[#71717A] hover:text-[#F4F4F5]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          );
        },
      },
      {
        id: 'frequency',
        size: 100,
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort('frequency')}
            className="flex items-center gap-1 font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA] hover:text-[#F4F4F5]"
          >
            Frequency
            <SortIcon active={sortBy === 'frequency'} dir={sortDir} />
          </button>
        ),
        cell: ({ row }) => (
          <span className="inline-flex rounded-full border border-[#262832] bg-[#14161C] px-2.5 py-0.5 font-mono text-[12px] tabular-nums text-[#D4D4D8]">
            {formatFrequency(row.original.frequency)}
          </span>
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        size: 136,
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort('status')}
            className="flex items-center gap-1 font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA] hover:text-[#F4F4F5]"
          >
            Status
            <SortIcon active={sortBy === 'status'} dir={sortDir} />
          </button>
        ),
        cell: ({ row }) => {
          const p = row.original;
          const norm = normalizeThreeWayStatus(p.status, p.needsReview);
          return (
            <select
              aria-label={`Status for ${p.title}`}
              value={norm}
              onChange={(e) =>
                inlinePatchMutation.mutate({
                  id: p.id,
                  payload: {
                    status: e.target.value,
                    needsReview: e.target.value === 'NEEDS_REVIEW',
                  },
                })
              }
              className={cn(
                'relative z-10 h-8 rounded-full border px-3 font-mono text-[12px] font-medium focus:outline-none',
                norm === 'SOLVED'
                  ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
                  : norm === 'NEEDS_REVIEW'
                    ? 'border-amber-500/35 bg-amber-500/15 text-amber-400'
                    : 'border-[#262832] bg-[#0C0D10] text-[#A1A1AA]'
              )}
            >
              <option value="SOLVED" className="bg-[#0C0D10] text-emerald-400">Completed</option>
              <option value="NEEDS_REVIEW" className="bg-[#0C0D10] text-amber-400">Revisit</option>
              <option value="NOT_STARTED" className="bg-[#0C0D10] text-[#A1A1AA]">Unsolved</option>
            </select>
          );
        },
      },
      {
        id: 'difficulty',
        accessorKey: 'difficulty',
        size: 100,
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort('difficulty')}
            className="flex items-center gap-1 font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA] hover:text-[#F4F4F5]"
          >
            Level
            <SortIcon active={sortBy === 'difficulty'} dir={sortDir} />
          </button>
        ),
        cell: ({ row }) => (
          <select
            aria-label={`Difficulty for ${row.original.title}`}
            value={row.original.difficulty}
            onChange={(e) =>
              inlinePatchMutation.mutate({
                id: row.original.id,
                payload: { difficulty: e.target.value },
              })
            }
            className={cn(
              'relative z-10 h-8 rounded-lg border border-transparent bg-transparent px-2 font-mono text-[13px] font-medium hover:border-[#262832] hover:bg-[#161820] focus:border-[#5278E8] focus:bg-[#060709] focus:outline-none',
              row.original.difficulty === 'EASY'
                ? 'text-emerald-400'
                : row.original.difficulty === 'HARD'
                  ? 'text-red-400'
                  : 'text-amber-400'
            )}
          >
            <option value="EASY" className="bg-[#0C0D10] text-emerald-400">Easy</option>
            <option value="MEDIUM" className="bg-[#0C0D10] text-amber-400">Medium</option>
            <option value="HARD" className="bg-[#0C0D10] text-red-400">Hard</option>
          </select>
        ),
      },
      {
        id: 'topics',
        size: 168,
        header: () => <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">Topic</span>,
        cell: ({ row }) => {
          const p = row.original;
          const primaryTopic = p.topics[0]?.name ?? '';
          return (
            <LazyTopicCell
              problemTitle={p.title}
              value={primaryTopic}
              topics={topicsData ?? []}
              onChange={(nextTopic) =>
                inlinePatchMutation.mutate({
                  id: p.id,
                  payload: { topics: [nextTopic] },
                })
              }
            />
          );
        },
      },
      {
        id: 'outcome',
        size: 82,
        header: () => <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">Result</span>,
        cell: ({ row }) => {
          const p = row.original;
          const cur = p.latestAttempt?.outcome ?? '';
          return (
            <select
              aria-label={`Outcome for ${p.title}`}
              value={cur}
              onChange={(e) => {
                if (!e.target.value) return;
                inlineAttemptMutation.mutate({
                  problemId: p.id,
                  payload: { outcome: e.target.value },
                });
              }}
              className={cn(
                'relative z-10 h-7 rounded-full border border-transparent px-2 font-mono text-[12px] font-medium hover:border-[#262832] focus:border-[#5278E8] focus:outline-none',
                cur === 'ACCEPTED'
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : cur === 'WRONG_ANSWER'
                    ? 'bg-red-500/10 text-red-400'
                    : cur === 'COULD_NOT_SOLVE'
                      ? 'bg-amber-500/10 text-amber-400'
                      : 'bg-transparent text-[#A1A1AA]'
              )}
            >
              <option value="" className="bg-[#0C0D10] text-[#71717A]">—</option>
              <option value="ACCEPTED" className="bg-[#0C0D10] text-emerald-400">AC</option>
              <option value="WRONG_ANSWER" className="bg-[#0C0D10] text-red-400">WA</option>
              <option value="COULD_NOT_SOLVE" className="bg-[#0C0D10] text-amber-400">CS</option>
              <option value="TIME_LIMIT_EXCEEDED" className="bg-[#0C0D10] text-orange-400">TLE</option>
            </select>
          );
        },
      },
      {
        id: 'totalTime',
        size: 86,
        header: () => <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">Time</span>,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => toggleExpand(row.original.id)}
            title="Click to expand full problem details and time breakdown"
            className="relative z-10 rounded-lg px-2 py-1 font-mono text-[13px] tabular-nums text-[#F4F4F5] hover:bg-[#161820]"
          >
            {formatMinutes(row.original.latestAttempt?.totalTimeMin)}
          </button>
        ),
      },
      {
        id: 'independent',
        size: 82,
        header: () => <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">Self</span>,
        cell: ({ row }) => {
          const p = row.original;
          const a = p.latestAttempt;
          return (
            <button
              type="button"
              onClick={() =>
                inlineAttemptMutation.mutate({
                  problemId: p.id,
                  payload: { solvedIndependently: !(a?.solvedIndependently ?? false) },
                })
              }
              className={cn(
                'relative z-10 rounded-full border px-2.5 py-0.5 font-mono text-[12px] font-medium transition-colors',
                a === null
                  ? 'border-transparent text-[#71717A] hover:border-[#262832] hover:text-[#E4E4E7]'
                  : a.solvedIndependently
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
              )}
            >
              {a === null ? '—' : a.solvedIndependently ? 'YES' : 'NO'}
            </button>
          );
        },
      },
      {
        id: 'lastSolvedAt',
        size: 132,
        header: () => <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">Date</span>,
        cell: ({ row }) => {
          const p = row.original;
          const iso = formatShortDate(p.lastSolvedAt ?? p.lastAttemptedAt);
          return (
            <DatePicker
              compact
              value={iso === '—' ? null : iso}
              placeholder="—"
              onChange={(v) => {
                inlineAttemptMutation.mutate({
                  problemId: p.id,
                  payload: { attemptedAt: v ? `${v}T12:00:00.000Z` : null },
                });
              }}
            />
          );
        },
      },
      {
        id: 'comment',
        size: 280,
        header: () => <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">Learning Note</span>,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <InlineCommentCell
              value={p.latestComment?.content ?? ''}
              onCommit={(content) =>
                inlineCommentMutation.mutate({
                  problemId: p.id,
                  commentId: p.latestComment?.id ?? null,
                  content,
                })
              }
            />
          );
        },
      },
    ],
    [items, selectedIds, expandedIds, sortBy, sortDir, topicsData]
  );

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const hasFilters = Boolean(search || difficulty || status || topic || independent);
  const allExpanded = items.length > 0 && expandedIds.size >= items.length;
  const visibleColumns = table.getVisibleLeafColumns();
  const visibleColumnCount = visibleColumns.length;
  const totalColumnSize = visibleColumns.reduce((sum, col) => sum + col.getSize(), 0) || 1;

  return (
    <div className="flex flex-1 flex-col px-5 py-6 sm:px-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-mono text-[24px] font-bold tracking-tight text-[#F4F4F5]">
            Listed by Company
          </h1>
          <p className="mt-1 text-[13px] text-[#8B8D98]">
            Company-tagged interview lists with frequency. Expand any row to edit time, status, and notes without leaving this page.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setImportOpen(true)}>
          <Upload className="h-3.5 w-3.5" /> Import CSV
        </Button>
      </div>

      {companiesLoading ? (
        <div className="mb-5 font-mono text-[13px] text-[#71717A]">Loading companies...</div>
      ) : (
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(companies ?? []).map((company) => (
            <CompanyCard
              key={company.id}
              company={company}
              active={selectedCompany?.slug === company.slug}
              onSelect={() =>
                setParam({
                  company: company.slug,
                  sortBy: undefined,
                  sortDir: undefined,
                  page: '1',
                })
              }
            />
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: 'All Problems', active: !status, onClick: () => setParam({ status: undefined }) },
            { label: 'Completed', active: status === 'SOLVED', onClick: () => setParam({ status: 'SOLVED' }) },
            { label: 'Revisit', active: status === 'NEEDS_REVIEW', onClick: () => setParam({ status: 'NEEDS_REVIEW' }) },
            { label: 'Unsolved', active: status === 'NOT_STARTED', onClick: () => setParam({ status: 'NOT_STARTED' }) },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={tab.onClick}
              className={cn(
                'rounded-full border px-4 py-1.5 font-mono text-[12px] transition-all',
                tab.active
                  ? 'border-[#3A3E4E] bg-[#161820] text-[#F4F4F5]'
                  : 'border-[#22242C] bg-[#0C0D10] text-[#8B8D98] hover:border-[#343744] hover:text-[#E4E4E7]'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-[12px] text-[#A1A1AA]">
            {selectedCompany
              ? `${selectedCompany.name} · ${pagination ? `${pagination.total} problems` : ''}`
              : ''}
          </span>
          <Button
            size="xs"
            variant="secondary"
            onClick={() =>
              setExpandedIds(allExpanded ? new Set() : new Set(items.map((i) => i.id)))
            }
          >
            {allExpanded ? 'Collapse Rows' : 'Expand All Rows'}
          </Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#22242C] bg-[#0C0D10] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
            <Input
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Filter problems, notes..."
              className="pl-8"
            />
          </div>
          <SelectInput
            aria-label="Filter by difficulty"
            value={difficulty}
            onChange={(e) => setParam({ difficulty: e.target.value || undefined })}
          >
            <option value="">All Levels</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </SelectInput>
          <SelectInput
            aria-label="Filter by topic"
            value={topic}
            onChange={(e) => setParam({ topic: e.target.value || undefined })}
          >
            <option value="">All Topics</option>
            {(topicsData ?? []).map((t) => (
              <option key={t.id} value={t.slug}>
                {t.name} ({t.problemCount})
              </option>
            ))}
          </SelectInput>
          <SelectInput
            aria-label="Filter by independence"
            value={independent}
            onChange={(e) => setParam({ independent: e.target.value || undefined })}
          >
            <option value="">By Self: Any</option>
            <option value="true">By Self: YES</option>
            <option value="false">By Self: NO</option>
          </SelectInput>
          <SelectInput
            aria-label="Sort company problems"
            value={sortBy}
            onChange={(e) =>
              setParam({
                sortBy: e.target.value,
                sortDir: e.target.value === 'frequency' ? 'desc' : 'asc',
              })
            }
          >
            <option value="frequency">Sort: Frequency</option>
            <option value="difficulty">Sort: Difficulty</option>
            <option value="status">Sort: Status</option>
            <option value="title">Sort: Title</option>
          </SelectInput>
          {hasFilters && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchDraft('');
                setParam({
                  search: undefined,
                  difficulty: undefined,
                  status: undefined,
                  topic: undefined,
                  independent: undefined,
                });
              }}
            >
              <X className="h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-[#5278E8]/40 bg-[#5278E8]/10 px-4 py-2">
          <span className="font-mono text-[12px] text-[#F4F4F5]">
            {selectedIds.size} row{selectedIds.size === 1 ? '' : 's'} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              onClick={() =>
                bulkMutation.mutate({
                  ids: Array.from(selectedIds),
                  status: 'SOLVED',
                  needsReview: false,
                })
              }
            >
              <Check className="h-3 w-3" /> Mark Completed
            </Button>
            <Button
              size="xs"
              onClick={() =>
                bulkMutation.mutate({
                  ids: Array.from(selectedIds),
                  status: 'NEEDS_REVIEW',
                  needsReview: true,
                })
              }
            >
              <RotateCcw className="h-3 w-3" /> Flag Revisit
            </Button>
            <Button
              size="xs"
              onClick={() =>
                bulkMutation.mutate({
                  ids: Array.from(selectedIds),
                  status: 'NOT_STARTED',
                  needsReview: false,
                })
              }
            >
              Mark Unsolved
            </Button>
            <Button size="xs" variant="ghost" onClick={() => setSelectedIds(new Set())}>
              Clear
            </Button>
          </div>
        </div>
      )}

      <div className="min-h-[640px] overflow-hidden rounded-xl border border-[#22242C] bg-[#0C0D10]">
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="divide-y divide-[#181920] p-4">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="flex h-12 items-center gap-4 px-2">
                  <div className="h-4 w-56 rounded bg-[#161820]" />
                  <div className="h-6 w-24 rounded-full bg-[#161820]" />
                  <div className="h-4 w-16 rounded bg-[#161820]" />
                  <div className="h-6 w-32 rounded-full bg-[#161820]" />
                  <div className="h-4 flex-1 rounded bg-[#14161C]" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No matching problems"
                description="Adjust your filters or import a company CSV to tag more problems."
              />
            </div>
          ) : (
            <table className="w-full table-fixed border-collapse text-left">
              <colgroup>
                {visibleColumns.map((col) => (
                  <col
                    key={col.id}
                    style={{ width: `${(col.getSize() / totalColumnSize) * 100}%` }}
                  />
                ))}
              </colgroup>
              <thead className="bg-[#090A0D]">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id} className="border-b border-[#22242C]">
                    {hg.headers.map((header) => (
                      <th
                        key={header.id}
                        className="relative h-11 select-none px-3.5 text-left font-normal"
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-[#181920]">
                {table.getRowModel().rows.map((row) => {
                  const p = row.original;
                  const isSelected = selectedIds.has(p.id);
                  const isExpanded = expandedIds.has(p.id);
                  const isSolved = normalizeThreeWayStatus(p.status, p.needsReview) === 'SOLVED';
                  return (
                    <React.Fragment key={row.id}>
                      <tr
                        className={cn(
                          'relative min-h-[52px]',
                          isSelected
                            ? 'bg-[#5278E8]/15'
                            : isSolved
                              ? 'bg-emerald-500/[0.03] hover:bg-emerald-500/[0.06] after:pointer-events-none after:absolute after:left-4 after:right-4 after:top-1/2 after:h-[1.5px] after:-translate-y-1/2 after:bg-emerald-400/45'
                              : isExpanded
                                ? 'bg-[#12141B]'
                                : 'hover:bg-[#14161C]'
                        )}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td
                            key={cell.id}
                            className="px-3.5 py-2.5 align-middle"
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <tr className="border-t border-[#1E2028]">
                            <td colSpan={visibleColumnCount} className="w-full p-0">
                              <ExpandedProblemRow
                                problem={p}
                                topicsList={topicsData ?? []}
                                isSaving={fullRecordMutation.isPending}
                                onSaveFullRecord={(payload) =>
                                  fullRecordMutation.mutate({
                                    problemId: p.id,
                                    commentId: p.latestComment?.id ?? null,
                                    ...payload,
                                  })
                                }
                              />
                            </td>
                          </tr>
                        )}
                      </AnimatePresence>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {pagination && (
          <div className="flex items-center justify-between border-t border-[#22242C] bg-[#090A0D] px-4 py-2.5 font-mono text-[12px] text-[#71717A]">
            <div className="flex items-center gap-3">
              <span>
                {pagination.total} rows · Page {pagination.page} of {Math.max(1, pagination.totalPages)}
              </span>
              <SelectInput
                aria-label="Rows per page"
                value={String(pageSize)}
                onChange={(e) => setParam({ pageSize: e.target.value, page: '1' })}
                className="h-7 text-[11px]"
              >
                <option value="25">25 / page</option>
                <option value="50">50 / page</option>
                <option value="100">100 / page</option>
              </SelectInput>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="xs"
                disabled={pagination.page <= 1}
                onClick={() => setParam({ page: String(pagination.page - 1) })}
              >
                Prev
              </Button>
              <Button
                size="xs"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setParam({ page: String(pagination.page + 1) })}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import Company CSV"
        description="Tag problems from a company list. Existing status, attempts, notes, and timestamps stay unchanged."
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            importMutation.mutate();
          }}
        >
          <div>
            <label className="mb-1 block font-mono text-[11px] uppercase text-[#A1A1AA]">Company Name</label>
            <Input
              value={importCompany}
              onChange={(e) => setImportCompany(e.target.value)}
              placeholder="IBM, Amazon, Google..."
            />
          </div>
          <div>
            <label className="mb-1 block font-mono text-[11px] uppercase text-[#A1A1AA]">CSV File</label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
              className="text-[12px] text-[#A1A1AA] file:mr-3 file:rounded-lg file:border file:border-[#262832] file:bg-[#14161C] file:px-3 file:py-1.5 file:font-mono file:text-[11px] file:text-[#F4F4F5] hover:file:bg-[#1B1D24]"
            />
            <p className="mt-1.5 font-mono text-[11px] text-[#71717A]">
              Leave the file empty to import the bundled IBM list (`ibm-all.csv`).
            </p>
          </div>
          {importResult && (
            <p className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-400">
              <Check className="h-3.5 w-3.5" /> {importResult}
            </p>
          )}
          {importMutation.error && (
            <p className="font-mono text-[11px] text-red-400">{(importMutation.error as Error).message}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="cta" disabled={importMutation.isPending}>
              {importMutation.isPending ? 'Importing...' : 'Import'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
