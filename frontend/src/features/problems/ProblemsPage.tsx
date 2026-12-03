import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type VisibilityState,
} from '@tanstack/react-table';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronRight,
  Columns3,
  Download,
  ExternalLink,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { api, type ProblemListItem } from '@/lib/api';
import {
  Button,
  EmptyState,
  Input,
  Modal,
  SelectInput,
  Textarea,
} from '@/components/ui/primitives';
import { DatePicker } from '@/components/ui/DatePicker';
import { cn, formatMinutes, formatShortDate } from '@/lib/utils';

const COL_VIS_KEY = 'lc_problems_col_visibility_v3';

function normalizeThreeWayStatus(
  status: string,
  needsReview: boolean
): 'SOLVED' | 'NEEDS_REVIEW' | 'NOT_STARTED' {
  if (status === 'SOLVED' && !needsReview) return 'SOLVED';
  if (status === 'NEEDS_REVIEW' || status === 'FAILED' || needsReview) return 'NEEDS_REVIEW';
  return 'NOT_STARTED';
}

function InlineNumberCell({
  value,
  placeholder = '—',
  widthClass = 'w-12',
  ariaLabel,
  onCommit,
}: {
  value: number | null | undefined;
  placeholder?: string;
  widthClass?: string;
  ariaLabel: string;
  onCommit: (next: number | null) => void;
}) {
  const [draft, setDraft] = React.useState(
    value !== null && value !== undefined ? String(value) : ''
  );
  React.useEffect(() => {
    setDraft(value !== null && value !== undefined ? String(value) : '');
  }, [value]);

  const commit = () => {
    const trimmed = draft.trim();
    const parsed = trimmed === '' ? null : Number.parseInt(trimmed, 10);
    if (trimmed !== '' && Number.isNaN(parsed)) {
      setDraft(value !== null && value !== undefined ? String(value) : '');
      return;
    }
    if (parsed !== (value ?? null)) {
      onCommit(parsed);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(value !== null && value !== undefined ? String(value) : '');
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={cn(
        'relative z-10 h-7 rounded-lg border border-transparent bg-transparent px-1.5 text-center font-mono text-[13px] tabular-nums text-[#E4E4E7] placeholder:text-[#52525B] hover:border-[#262832] hover:bg-[#14161C] focus:border-[#5278E8] focus:bg-[#060709] focus:outline-none',
        widthClass
      )}
    />
  );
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
    if (trimmed !== value.trim()) {
      onCommit(trimmed);
    }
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

function ExpandedProblemRow({
  problem,
  topicsList,
  isSaving,
  onSaveFullRecord,
}: {
  problem: ProblemListItem;
  topicsList: Array<{ id: number; name: string; slug: string }>;
  isSaving: boolean;
  onSaveFullRecord: (data: {
    hasAttemptInput: boolean;
    problemPatch: Record<string, unknown>;
    attemptPatch: Record<string, unknown>;
    commentText: string | null;
  }) => void;
}) {
  const a = problem.latestAttempt;
  const initStatus = normalizeThreeWayStatus(problem.status, problem.needsReview);
  const initDate = formatShortDate(problem.lastSolvedAt ?? problem.lastAttemptedAt);

  const [title, setTitle] = React.useState(problem.title);
  const [url, setUrl] = React.useState(problem.leetcodeUrl ?? '');
  const [status, setStatus] = React.useState<'SOLVED' | 'NEEDS_REVIEW' | 'NOT_STARTED'>(initStatus);
  const [difficulty, setDifficulty] = React.useState(problem.difficulty);
  const [topicName, setTopicName] = React.useState(problem.topics[0]?.name ?? 'Arrays & Hashing');
  const [outcome, setOutcome] = React.useState(a?.outcome ?? 'ACCEPTED');
  const [solvedIndependently, setSolvedIndependently] = React.useState(a?.solvedIndependently ?? true);
  const [submitCount, setSubmitCount] = React.useState(a?.submitCount !== undefined ? String(a.submitCount) : '1');
  const [readMin, setReadMin] = React.useState(a?.readingTimeMin != null ? String(a.readingTimeMin) : '');
  const [thinkMin, setThinkMin] = React.useState(a?.thinkingTimeMin != null ? String(a.thinkingTimeMin) : '');
  const [codeMin, setCodeMin] = React.useState(a?.codingTimeMin != null ? String(a.codingTimeMin) : '');
  const [debugMin, setDebugMin] = React.useState(a?.debugTimeMin != null ? String(a.debugTimeMin) : '');
  const [solvedDate, setSolvedDate] = React.useState<string | null>(initDate === '—' ? null : initDate);
  const [noteDraft, setNoteDraft] = React.useState(problem.latestComment?.content ?? '');

  React.useEffect(() => {
    setTitle(problem.title);
    setUrl(problem.leetcodeUrl ?? '');
    setStatus(normalizeThreeWayStatus(problem.status, problem.needsReview));
    setDifficulty(problem.difficulty);
    setTopicName(problem.topics[0]?.name ?? 'Arrays & Hashing');
    setOutcome(problem.latestAttempt?.outcome ?? 'ACCEPTED');
    setSolvedIndependently(problem.latestAttempt?.solvedIndependently ?? true);
    setSubmitCount(problem.latestAttempt?.submitCount !== undefined ? String(problem.latestAttempt.submitCount) : '1');
    setReadMin(problem.latestAttempt?.readingTimeMin != null ? String(problem.latestAttempt.readingTimeMin) : '');
    setThinkMin(problem.latestAttempt?.thinkingTimeMin != null ? String(problem.latestAttempt.thinkingTimeMin) : '');
    setCodeMin(problem.latestAttempt?.codingTimeMin != null ? String(problem.latestAttempt.codingTimeMin) : '');
    setDebugMin(problem.latestAttempt?.debugTimeMin != null ? String(problem.latestAttempt.debugTimeMin) : '');
    const d = formatShortDate(problem.lastSolvedAt ?? problem.lastAttemptedAt);
    setSolvedDate(d === '—' ? null : d);
    setNoteDraft(problem.latestComment?.content ?? '');
  }, [problem]);

  const toNum = (s: string) => {
    const t = s.trim();
    if (!t) return null;
    const n = Number.parseInt(t, 10);
    return Number.isNaN(n) ? null : n;
  };

  const rVal = toNum(readMin);
  const tVal = toNum(thinkMin);
  const cVal = toNum(codeMin);
  const dVal = toNum(debugMin);
  const computedTotal =
    rVal !== null || tVal !== null || cVal !== null || dVal !== null
      ? (rVal ?? 0) + (tVal ?? 0) + (cVal ?? 0) + (dVal ?? 0)
      : (a?.totalTimeMin ?? null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    // Only write attempt data if an attempt already exists or the user actually entered attempt info.
    // Never fabricate an attempt for an untouched problem.
    const hasAttemptInput =
      a !== null ||
      rVal !== null ||
      tVal !== null ||
      cVal !== null ||
      dVal !== null ||
      solvedDate !== null ||
      status === 'SOLVED';
    onSaveFullRecord({
      hasAttemptInput,
      problemPatch: {
        title: title.trim() || problem.title,
        leetcodeUrl: url.trim() || null,
        status,
        needsReview: status === 'NEEDS_REVIEW',
        difficulty,
        topics: topicName ? [topicName] : [],
      },
      attemptPatch: {
        outcome,
        solvedIndependently,
        submitCount: toNum(submitCount) ?? 1,
        readingTimeMin: rVal,
        thinkingTimeMin: tVal,
        codingTimeMin: cVal,
        debugTimeMin: dVal,
        totalTimeMin: computedTotal,
        attemptedAt: solvedDate ? `${solvedDate}T12:00:00.000Z` : null,
      },
      commentText:
        noteDraft.trim() !== (problem.latestComment?.content ?? '').trim()
          ? noteDraft.trim()
          : null,
    });
  };

  return (
    <motion.form
      onSubmit={handleSave}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.16 }}
      className="bg-[#090A0D] px-6 py-5"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 6 cols: Full Metadata + Time Phase Editor */}
        <div className="lg:col-span-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Problem Name
              </label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                LeetCode URL
              </label>
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://leetcode.com/problems/..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* 3-Way Status Pills */}
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Status
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#22242C] bg-[#0C0D10] p-1">
                {(
                  [
                    { val: 'SOLVED', label: 'Done', active: 'bg-emerald-500/20 text-emerald-400' },
                    { val: 'NEEDS_REVIEW', label: 'Revisit', active: 'bg-amber-500/20 text-amber-400' },
                    { val: 'NOT_STARTED', label: 'Todo', active: 'bg-[#1C1E26] text-[#F4F4F5]' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setStatus(opt.val)}
                    className={cn(
                      'rounded-md py-1 font-mono text-[11px] font-medium transition-colors',
                      status === opt.val ? opt.active : 'text-[#71717A] hover:text-[#D4D4D8]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty Pills */}
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Difficulty
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#22242C] bg-[#0C0D10] p-1">
                {(
                  [
                    { val: 'EASY', label: 'Easy', active: 'bg-emerald-500/20 text-emerald-400' },
                    { val: 'MEDIUM', label: 'Med', active: 'bg-amber-500/20 text-amber-400' },
                    { val: 'HARD', label: 'Hard', active: 'bg-red-500/20 text-red-400' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setDifficulty(opt.val)}
                    className={cn(
                      'rounded-md py-1 font-mono text-[11px] font-medium transition-colors',
                      difficulty === opt.val ? opt.active : 'text-[#71717A] hover:text-[#D4D4D8]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Topic Selector */}
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Topic
              </label>
              <SelectInput
                className="h-9 w-full"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
              >
                {topicsList.map((t) => (
                  <option key={t.id} value={t.name} className="bg-[#0C0D10]">
                    {t.name}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>

          {/* Attempt Details Row: Result, Submits, By Self, shadcn Calendar DatePicker */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Result
              </label>
              <SelectInput
                className="h-9 w-full"
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
              >
                <option value="ACCEPTED" className="bg-[#0C0D10]">AC</option>
                <option value="WRONG_ANSWER" className="bg-[#0C0D10]">WA</option>
                <option value="COULD_NOT_SOLVE" className="bg-[#0C0D10]">CS</option>
                <option value="TIME_LIMIT_EXCEEDED" className="bg-[#0C0D10]">TLE</option>
              </SelectInput>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Submits
              </label>
              <Input
                type="number"
                min={0}
                className="h-9 font-mono"
                value={submitCount}
                onChange={(e) => setSubmitCount(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                By Yourself?
              </label>
              <button
                type="button"
                onClick={() => setSolvedIndependently((v) => !v)}
                className={cn(
                  'h-9 w-full rounded-lg border font-mono text-[12px] font-medium transition-colors',
                  solvedIndependently
                    ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
                    : 'border-amber-500/35 bg-amber-500/15 text-amber-400'
                )}
              >
                {solvedIndependently ? 'YES (Self)' : 'NO (Assisted)'}
              </button>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                Solved Date
              </label>
              <DatePicker value={solvedDate} onChange={setSolvedDate} placeholder="Pick date" />
            </div>
          </div>

          {/* R / T / C / D / Total Time Cards */}
          <div className="grid grid-cols-5 gap-2">
            {[
              { label: 'Read', value: readMin, set: setReadMin },
              { label: 'Think', value: thinkMin, set: setThinkMin },
              { label: 'Code', value: codeMin, set: setCodeMin },
              { label: 'Debug', value: debugMin, set: setDebugMin },
            ].map((box) => (
              <div
                key={box.label}
                className="flex flex-col items-center rounded-xl border border-[#22242C] bg-[#0C0D10] px-2 py-2"
              >
                <span className="font-mono text-[10px] uppercase text-[#71717A]">{box.label}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={box.value}
                  onChange={(e) => box.set(e.target.value)}
                  className="mt-1 h-7 w-14 rounded-md bg-transparent text-center font-mono text-[14px] text-[#F4F4F5] placeholder:text-[#52525B] focus:bg-[#14161C] focus:outline-none"
                />
              </div>
            ))}
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#262832] bg-[#12141A] px-2 py-2">
              <span className="font-mono text-[10px] uppercase text-[#7A9AF2]">Total</span>
              <span className="mt-1 font-mono text-[14px] font-semibold tabular-nums text-[#F4F4F5]">
                {computedTotal !== null ? `${computedTotal}m` : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Right 6 cols: Full Learning Note + Save Action */}
        <div className="lg:col-span-6 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-3.5 w-3.5 text-[#7A9AF2]" />
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                Learning Note ({problem.commentCount} total)
              </span>
            </div>
            <Link
              to={`/problems/${problem.id}`}
              className="inline-flex items-center gap-1 font-mono text-[12px] text-[#7A9AF2] hover:underline"
            >
              Open Full Problem History <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <Textarea
            rows={7}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Write your full approach, mistake analysis, complexity notes, or key takeaway..."
            className="flex-1 text-[13px] leading-relaxed"
          />

          <div className="flex items-center justify-between pt-1">
            <span className="font-mono text-[11px] text-[#71717A]">
              {problem.attemptCount} attempt{problem.attemptCount === 1 ? '' : 's'} logged
            </span>
            <Button type="submit" size="md" variant="cta" disabled={isSaving}>
              <Check className="h-4 w-4" />
              {isSaving ? 'Saving...' : 'Save Whole Record'}
            </Button>
          </div>
        </div>
      </div>
    </motion.form>
  );
}

export function ProblemsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const search = searchParams.get('search') ?? '';
  const difficulty = searchParams.get('difficulty') ?? '';
  const status = searchParams.get('status') ?? '';
  const topic = searchParams.get('topic') ?? '';
  const needsReview = searchParams.get('needsReview') ?? '';
  const independent = searchParams.get('independent') ?? '';
  const sortBy = searchParams.get('sortBy') ?? 'lastSolvedAt';
  const sortDir = (searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc';
  const page = Number.parseInt(searchParams.get('page') ?? '1', 10) || 1;
  const pageSize = Number.parseInt(searchParams.get('pageSize') ?? '25', 10) || 25;

  const [searchDraft, setSearchDraft] = React.useState(search);
  const [selectedIds, setSelectedIds] = React.useState<Set<number>>(new Set());
  const [expandedIds, setExpandedIds] = React.useState<Set<number>>(new Set());
  const [showColMenu, setShowColMenu] = React.useState(false);
  const [editingTitleId, setEditingTitleId] = React.useState<number | null>(null);
  const [titleDraft, setTitleDraft] = React.useState('');
  const [addOpen, setAddOpen] = React.useState(searchParams.get('new') === '1');
  const [newForm, setNewForm] = React.useState({
    title: '',
    leetcodeUrl: '',
    difficulty: 'MEDIUM',
    status: 'NOT_STARTED',
    topics: 'Arrays & Hashing',
  });

  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>(() => {
    try {
      const saved = localStorage.getItem(COL_VIS_KEY);
      return saved ? (JSON.parse(saved) as VisibilityState) : { submits: false, timePhases: false };
    } catch {
      return { submits: false, timePhases: false };
    }
  });

  React.useEffect(() => {
    try {
      localStorage.setItem(COL_VIS_KEY, JSON.stringify(columnVisibility));
    } catch {
      // ignore
    }
  }, [columnVisibility]);

  React.useEffect(() => {
    setSearchDraft(search);
  }, [search]);

  React.useEffect(() => {
    if (searchParams.get('new') === '1') setAddOpen(true);
  }, [searchParams]);

  const setParam = React.useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      if (!('page' in patch)) next.set('page', '1');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  React.useEffect(() => {
    const t = setTimeout(() => {
      if (searchDraft !== search) {
        setParam({ search: searchDraft.trim() || undefined });
      }
    }, 220);
    return () => clearTimeout(t);
  }, [searchDraft, search, setParam]);

  // Refetch only the visible problems list right away; other views are just
  // marked stale and refetch lazily when the user opens them.
  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['problems'] });
    queryClient.invalidateQueries({ queryKey: ['problems-by-topic'], refetchType: 'none' });
    queryClient.invalidateQueries({ queryKey: ['dashboard'], refetchType: 'none' });
    queryClient.invalidateQueries({ queryKey: ['analytics'], refetchType: 'none' });
    queryClient.invalidateQueries({ queryKey: ['problem'], refetchType: 'none' });
  };

  type ProblemsPageData = Awaited<ReturnType<typeof api.listProblems>>;

  // Optimistically patch a problem in every cached problems page so edits feel instant.
  const patchCachedProblem = async (
    id: number,
    updater: (p: ProblemListItem) => ProblemListItem
  ) => {
    await queryClient.cancelQueries({ queryKey: ['problems'] });
    const snapshots = queryClient.getQueriesData<ProblemsPageData>({ queryKey: ['problems'] });
    queryClient.setQueriesData<ProblemsPageData>({ queryKey: ['problems'] }, (old) =>
      old ? { ...old, items: old.items.map((p) => (p.id === id ? updater(p) : p)) } : old
    );
    return { snapshots };
  };

  const rollback = (ctx: { snapshots: Array<[readonly unknown[], ProblemsPageData | undefined]> } | undefined) => {
    ctx?.snapshots.forEach(([key, value]) => queryClient.setQueryData(key, value));
  };

  const { data: topicsData } = useQuery({
    queryKey: ['topics'],
    queryFn: api.listTopics,
    staleTime: 5 * 60_000,
  });

  const { data, isLoading } = useQuery({
    queryKey: [
      'problems',
      { search, difficulty, status, topic, needsReview, independent, sortBy, sortDir, page, pageSize },
    ],
    queryFn: () =>
      api.listProblems({
        search,
        difficulty,
        status,
        topic,
        needsReview,
        independent,
        sortBy,
        sortDir,
        page,
        pageSize,
      }),
    // Keep showing the current rows while the next filter/page loads (no loading flash)
    placeholderData: keepPreviousData,
  });

  const inlinePatchMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) =>
      api.updateProblem(id, payload),
    onMutate: ({ id, payload }) =>
      patchCachedProblem(id, (p) => {
        const next = { ...p, ...(payload as Partial<ProblemListItem>) };
        if (Array.isArray(payload.topics) && topicsData) {
          next.topics = (payload.topics as string[])
            .map((name) => topicsData.find((t) => t.name === name))
            .filter((t): t is NonNullable<typeof t> => Boolean(t));
        }
        return next;
      }),
    onError: (_err, _vars, ctx) => rollback(ctx),
    onSettled: invalidateAll,
  });

  const inlineAttemptMutation = useMutation({
    mutationFn: ({ problemId, payload }: { problemId: number; payload: Record<string, unknown> }) =>
      api.upsertLatestAttempt(problemId, payload),
    onMutate: ({ problemId, payload }) =>
      patchCachedProblem(problemId, (p) => {
        if (!p.latestAttempt) return p;
        const merged = { ...p.latestAttempt, ...(payload as Record<string, never>) };
        const timeKeys = ['readingTimeMin', 'thinkingTimeMin', 'codingTimeMin', 'debugTimeMin'] as const;
        if (timeKeys.some((k) => k in payload) && !('totalTimeMin' in payload)) {
          merged.totalTimeMin = timeKeys.reduce((sum, k) => sum + (merged[k] ?? 0), 0);
        }
        return { ...p, latestAttempt: merged };
      }),
    onError: (_err, _vars, ctx) => rollback(ctx),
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
      if (commentId) {
        return api.updateComment(commentId, { content });
      }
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

  const createMutation = useMutation({
    mutationFn: api.createProblem,
    onSuccess: () => {
      setAddOpen(false);
      setNewForm({
        title: '',
        leetcodeUrl: '',
        difficulty: 'MEDIUM',
        status: 'NOT_STARTED',
        topics: 'Arrays & Hashing',
      });
      setParam({ new: undefined });
      invalidateAll();
    },
  });

  const items = data?.items ?? [];
  const pagination = data?.pagination;

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setParam({ sortBy: field, sortDir: sortDir === 'asc' ? 'desc' : 'asc' });
    } else {
      setParam({ sortBy: field, sortDir: 'asc' });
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
          if (editingTitleId === p.id) {
            return (
              <input
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => {
                  setEditingTitleId(null);
                  if (titleDraft.trim() && titleDraft.trim() !== p.title) {
                    inlinePatchMutation.mutate({ id: p.id, payload: { title: titleDraft.trim() } });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  if (e.key === 'Escape') setEditingTitleId(null);
                }}
                className="relative z-20 h-8 w-full rounded-lg border border-[#5278E8] bg-[#060709] px-2.5 text-[14px] text-[#F4F4F5] focus:outline-none"
              />
            );
          }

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
              <button
                type="button"
                title="Rename inline"
                onClick={() => {
                  setEditingTitleId(p.id);
                  setTitleDraft(p.title);
                }}
                className="relative z-10 shrink-0 opacity-0 text-[#71717A] transition-opacity hover:text-[#F4F4F5] group-hover/title:opacity-100"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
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
        size: 195,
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
        id: 'submits',
        size: 64,
        header: () => <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">Sub</span>,
        cell: ({ row }) => (
          <InlineNumberCell
            ariaLabel={`Submit count for ${row.original.title}`}
            value={row.original.latestAttempt?.submitCount}
            widthClass="w-11"
            onCommit={(val) =>
              inlineAttemptMutation.mutate({
                problemId: row.original.id,
                payload: { submitCount: val ?? 0 },
              })
            }
          />
        ),
      },
      {
        id: 'timePhases',
        size: 185,
        header: () => (
          <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">
            R / T / C / D
          </span>
        ),
        cell: ({ row }) => {
          const p = row.original;
          const a = p.latestAttempt;
          return (
            <div className="flex items-center gap-0.5">
              <InlineNumberCell
                ariaLabel={`Reading min for ${p.title}`}
                value={a?.readingTimeMin}
                placeholder="R"
                widthClass="w-9"
                onCommit={(val) =>
                  inlineAttemptMutation.mutate({ problemId: p.id, payload: { readingTimeMin: val } })
                }
              />
              <span className="text-[#52525B]">/</span>
              <InlineNumberCell
                ariaLabel={`Thinking min for ${p.title}`}
                value={a?.thinkingTimeMin}
                placeholder="T"
                widthClass="w-9"
                onCommit={(val) =>
                  inlineAttemptMutation.mutate({ problemId: p.id, payload: { thinkingTimeMin: val } })
                }
              />
              <span className="text-[#52525B]">/</span>
              <InlineNumberCell
                ariaLabel={`Coding min for ${p.title}`}
                value={a?.codingTimeMin}
                placeholder="C"
                widthClass="w-9"
                onCommit={(val) =>
                  inlineAttemptMutation.mutate({ problemId: p.id, payload: { codingTimeMin: val } })
                }
              />
              <span className="text-[#52525B]">/</span>
              <InlineNumberCell
                ariaLabel={`Debug min for ${p.title}`}
                value={a?.debugTimeMin}
                placeholder="D"
                widthClass="w-9"
                onCommit={(val) =>
                  inlineAttemptMutation.mutate({ problemId: p.id, payload: { debugTimeMin: val } })
                }
              />
            </div>
          );
        },
      },
      {
        id: 'totalTime',
        size: 86,
        header: () => <span className="font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA]">Time</span>,
        cell: ({ row }) => {
          const a = row.original.latestAttempt;
          return (
            <button
              type="button"
              onClick={() => toggleExpand(row.original.id)}
              title="Click to expand R/T/C/D time breakdown"
              className="relative z-10 rounded-lg px-2 py-1 font-mono text-[13px] tabular-nums text-[#F4F4F5] hover:bg-[#161820]"
            >
              {formatMinutes(a?.totalTimeMin)}
            </button>
          );
        },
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
        accessorKey: 'lastSolvedAt',
        size: 132,
        header: () => (
          <button
            type="button"
            onClick={() => toggleSort('lastSolvedAt')}
            className="flex items-center gap-1 font-mono text-[12px] uppercase tracking-wider text-[#A1A1AA] hover:text-[#F4F4F5]"
          >
            Date
            <SortIcon active={sortBy === 'lastSolvedAt'} dir={sortDir} />
          </button>
        ),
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
        size: 360,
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
    [items, selectedIds, expandedIds, sortBy, sortDir, editingTitleId, titleDraft, topicsData]
  );

  const table = useReactTable({
    data: items,
    columns,
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
    columnResizeMode: 'onChange',
    getCoreRowModel: getCoreRowModel(),
  });

  const hasFilters = Boolean(search || difficulty || status || topic || needsReview || independent);
  const allExpanded = items.length > 0 && expandedIds.size >= items.length;

  return (
    <div className="flex flex-1 flex-col px-5 py-6 sm:px-8">
      {/* Scope Switcher Bar (3-way: All, Completed, Revisit, Unsolved) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: 'All Problems', active: !status && !needsReview, onClick: () => setParam({ status: undefined, needsReview: undefined }) },
            { label: 'Completed', active: status === 'SOLVED', onClick: () => setParam({ status: 'SOLVED', needsReview: undefined }) },
            { label: 'Revisit', active: needsReview === 'true' || status === 'NEEDS_REVIEW', onClick: () => setParam({ status: undefined, needsReview: 'true' }) },
            { label: 'Unsolved', active: status === 'NOT_STARTED', onClick: () => setParam({ status: 'NOT_STARTED', needsReview: undefined }) },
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
            {pagination ? `${pagination.total} problems · Click > on any row for full data` : ''}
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

      {/* Rounded Filter Toolbar */}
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

          {hasFilters && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchDraft('');
                setSearchParams({}, { replace: true });
              }}
            >
              <X className="h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Button size="sm" variant="secondary" onClick={() => setShowColMenu((v) => !v)}>
              <Columns3 className="h-3.5 w-3.5" /> Columns
            </Button>
            {showColMenu && (
              <div className="absolute right-0 top-9 z-30 w-48 rounded-xl border border-[#262832] bg-[#0C0D10] p-2.5 shadow-xl">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                  Toggle Columns
                </div>
                {table
                  .getAllLeafColumns()
                  .filter((col) => col.id !== 'select')
                  .map((col) => (
                    <label
                      key={col.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[12px] text-[#A1A1AA] hover:bg-[#161820] hover:text-[#F4F4F5]"
                    >
                      <input
                        type="checkbox"
                        checked={col.getIsVisible()}
                        onChange={col.getToggleVisibilityHandler()}
                        className="accent-[#5278E8]"
                      />
                      <span className="font-mono">{col.id}</span>
                    </label>
                  ))}
              </div>
            )}
          </div>

          <a
            href="/api/imports/export?format=csv"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#262832] bg-[#0C0D10] px-3 text-[12px] font-medium text-[#E4E4E7] hover:bg-[#181A20]"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>

          <Button size="sm" variant="cta" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Problem
          </Button>
        </div>
      </div>

      {/* Bulk Action Bar */}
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

      {/* Rounded Table Container — min-h prevents footer CLS while loading */}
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
                description="Adjust your filters or add a new problem to your tracker."
                action={
                  <Button variant="cta" onClick={() => setAddOpen(true)}>
                    <Plus className="h-3.5 w-3.5" /> Add Problem
                  </Button>
                }
              />
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="bg-[#090A0D]">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id} className="border-b border-[#22242C]">
                    {hg.headers.map((header) => (
                      <th
                        key={header.id}
                        style={{ width: header.getSize() }}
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
                  const isSolved =
                    normalizeThreeWayStatus(p.status, p.needsReview) === 'SOLVED';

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
                            style={{ width: cell.column.getSize() }}
                            className="px-3.5 py-2.5 align-middle"
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>

                      {/* Expandable Full Problem Data Panel */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <tr className="border-t border-[#1E2028]">
                            <td colSpan={row.getVisibleCells().length} className="p-0">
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

        {/* Pagination Footer */}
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

      {/* Add Problem Modal */}
      <Modal
        open={addOpen}
        onOpenChange={(v) => {
          setAddOpen(v);
          if (!v && searchParams.get('new')) setParam({ new: undefined });
        }}
        title="Add LeetCode Problem"
        description="Add a new problem to your local tracker."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate({
              title: newForm.title,
              leetcodeUrl: newForm.leetcodeUrl || null,
              difficulty: newForm.difficulty,
              status: newForm.status,
              needsReview: newForm.status === 'NEEDS_REVIEW',
              topics: newForm.topics
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            });
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block font-mono text-[11px] uppercase text-[#A1A1AA]">Problem Name *</label>
            <Input
              required
              placeholder="Two Sum"
              value={newForm.title}
              onChange={(e) => setNewForm((f) => ({ ...f, title: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block font-mono text-[11px] uppercase text-[#A1A1AA]">LeetCode URL</label>
            <Input
              type="url"
              placeholder="https://leetcode.com/problems/two-sum/"
              value={newForm.leetcodeUrl}
              onChange={(e) => setNewForm((f) => ({ ...f, leetcodeUrl: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase text-[#A1A1AA]">Difficulty</label>
              <SelectInput
                className="w-full"
                value={newForm.difficulty}
                onChange={(e) => setNewForm((f) => ({ ...f, difficulty: e.target.value }))}
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </SelectInput>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase text-[#A1A1AA]">Status</label>
              <SelectInput
                className="w-full"
                value={newForm.status}
                onChange={(e) => setNewForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="NOT_STARTED">Unsolved</option>
                <option value="NEEDS_REVIEW">Revisit</option>
                <option value="SOLVED">Completed</option>
              </SelectInput>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-mono text-[11px] uppercase text-[#A1A1AA]">Topic</label>
            <SelectInput
              className="w-full"
              value={newForm.topics}
              onChange={(e) => setNewForm((f) => ({ ...f, topics: e.target.value }))}
            >
              {(topicsData ?? []).map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </SelectInput>
          </div>
          {createMutation.error && (
            <p className="font-mono text-[11px] text-red-400">
              {(createMutation.error as Error).message}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="cta" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Saving...' : 'Create Problem'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function LazyTopicCell({
  problemTitle,
  value,
  topics,
  onChange,
}: {
  problemTitle: string;
  value: string;
  topics: Array<{ id: number; name: string }>;
  onChange: (next: string) => void;
}) {
  const [editing, setEditing] = React.useState(false);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="relative z-10 max-w-[185px] truncate rounded-full border border-[#22242C] bg-[#14161C] px-3 py-1 font-mono text-[12px] text-[#D4D4D8] hover:border-[#3A3E4E] hover:text-white"
      >
        {value || 'Select topic'}
      </button>
    );
  }

  return (
    <select
      autoFocus
      aria-label={`Category for ${problemTitle}`}
      value={value}
      onBlur={() => setEditing(false)}
      onChange={(e) => {
        setEditing(false);
        if (e.target.value && e.target.value !== value) {
          onChange(e.target.value);
        }
      }}
      className="relative z-20 h-8 max-w-[185px] truncate rounded-full border border-[#5278E8] bg-[#0C0D10] px-2.5 font-mono text-[12px] text-[#F4F4F5] focus:outline-none"
    >
      {!value && <option value="" className="bg-[#0C0D10]">Select topic...</option>}
      {topics.map((t) => (
        <option key={t.id} value={t.name} className="bg-[#0C0D10]">
          {t.name}
        </option>
      ))}
    </select>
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
