import * as React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Check, MessageSquare } from 'lucide-react';
import { type ProblemListItem } from '@/lib/api';
import { Button, Input, SelectInput, Textarea } from '@/components/ui/primitives';
import { DatePicker } from '@/components/ui/DatePicker';
import { cn, formatShortDate } from '@/lib/utils';

export function normalizeThreeWayStatus(
  status: string,
  needsReview: boolean
): 'SOLVED' | 'NEEDS_REVIEW' | 'NOT_STARTED' {
  if (status === 'SOLVED' && !needsReview) return 'SOLVED';
  if (status === 'NEEDS_REVIEW' || status === 'FAILED' || needsReview) return 'NEEDS_REVIEW';
  return 'NOT_STARTED';
}

export function ExpandedProblemRow({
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
      className="w-full bg-[#090A0D] px-6 py-5"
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

export function LazyTopicCell({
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
