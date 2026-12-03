import * as React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  MessageSquare,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  Button,
  DifficultyText,
  EmptyState,
  Input,
  Modal,
  OutcomeBadge,
  SelectInput,
  StatusBadge,
  Textarea,
} from '@/components/ui/primitives';
import { cn, formatMinutes, formatShortDate } from '@/lib/utils';

export function ProblemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const problemId = Number.parseInt(id ?? '', 10);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [attemptOpen, setAttemptOpen] = React.useState(false);
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [commentText, setCommentText] = React.useState('');
  const [commentCategory, setCommentCategory] = React.useState('APPROACH');
  const [editingCommentId, setEditingCommentId] = React.useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = React.useState('');
  const [editingTitle, setEditingTitle] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState('');

  const [attemptForm, setAttemptForm] = React.useState({
    outcome: 'ACCEPTED',
    solvingMode: 'INDEPENDENT',
    solvedIndependently: true,
    submitCount: '1',
    readingTimeMin: '3',
    thinkingTimeMin: '10',
    codingTimeMin: '5',
    debugTimeMin: '2',
    timeComplexity: '',
    spaceComplexity: '',
    confidence: '4',
    lessonsLearned: '',
    markForReview: false,
  });

  const [reviewForm, setReviewForm] = React.useState({
    status: 'COMPLETED',
    confidenceAfter: '4',
    notes: '',
  });

  const { data: problem, isLoading, error } = useQuery({
    queryKey: ['problem', problemId],
    queryFn: () => api.getProblem(problemId),
    enabled: Number.isFinite(problemId),
  });

  React.useEffect(() => {
    if (problem) setTitleDraft(problem.title);
  }, [problem]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['problem', problemId] });
    queryClient.invalidateQueries({ queryKey: ['problems'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
  };

  const patchProblem = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.updateProblem(problemId, payload),
    onSuccess: () => {
      setEditingTitle(false);
      invalidateAll();
    },
  });

  const addAttempt = useMutation({
    mutationFn: api.createAttempt,
    onSuccess: () => {
      setAttemptOpen(false);
      invalidateAll();
    },
  });

  const addComment = useMutation({
    mutationFn: api.createComment,
    onSuccess: () => {
      setCommentText('');
      invalidateAll();
    },
  });

  const updateComment = useMutation({
    mutationFn: ({ commentId, content }: { commentId: number; content: string }) =>
      api.updateComment(commentId, { content }),
    onSuccess: () => {
      setEditingCommentId(null);
      setEditingCommentText('');
      invalidateAll();
    },
  });

  const deleteComment = useMutation({
    mutationFn: api.deleteComment,
    onSuccess: invalidateAll,
  });

  const addReview = useMutation({
    mutationFn: api.createReview,
    onSuccess: () => {
      setReviewOpen(false);
      setReviewForm({ status: 'COMPLETED', confidenceAfter: '4', notes: '' });
      invalidateAll();
    },
  });

  const reviewInsight = useMutation({
    mutationFn: ({ insightId, reviewState }: { insightId: number; reviewState: string }) =>
      api.reviewInsight(insightId, { reviewState }),
    onSuccess: invalidateAll,
  });

  const analyzeProblem = useMutation({
    mutationFn: () =>
      api.triggerAIAnalysis({
        provider: 'gemini-cli',
        scope: 'SINGLE_PROBLEM',
        problemId,
      }),
    onSuccess: invalidateAll,
  });

  if (isLoading) {
    return <div className="p-6 font-mono text-[12px] text-[#71717A]">Loading problem record...</div>;
  }

  if (error || !problem) {
    return (
      <div className="p-6">
        <EmptyState
          title="Problem not found"
          description={(error as Error)?.message || 'This problem record does not exist.'}
          action={<Button onClick={() => navigate('/problems')}>Back to Problems</Button>}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Header Bar */}
      <div className="border-b border-[#292A30] bg-[#101114] px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/problems"
              className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#292A30] bg-[#15161A] text-[#A1A1AA] hover:text-[#F4F4F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#71717A]">
                  {problem.leetcodeNumber ? `#${problem.leetcodeNumber}` : `ID:${problem.id}`}
                </span>
                <DifficultyText difficulty={problem.difficulty} />
                <StatusBadge status={problem.status} />
                {problem.leetcodeUrl && (
                  <a
                    href={problem.leetcodeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#5278E8] hover:underline"
                  >
                    LeetCode <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              {editingTitle ? (
                <div className="mt-1 flex items-center gap-1.5">
                  <Input
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    className="w-80"
                  />
                  <Button
                    size="xs"
                    variant="primary"
                    onClick={() => patchProblem.mutate({ title: titleDraft })}
                  >
                    Save
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setEditingTitle(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <h2
                  onClick={() => setEditingTitle(true)}
                  title="Click to rename"
                  className="mt-0.5 cursor-pointer truncate text-[16px] font-semibold text-[#F4F4F5] hover:text-[#7A9AF2]"
                >
                  {problem.title}
                </h2>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" onClick={() => setAttemptOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Log Attempt
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setReviewOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Log Review
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={analyzeProblem.isPending}
              onClick={() => analyzeProblem.mutate()}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {analyzeProblem.isPending ? 'Analyzing...' : 'AI Analyze'}
            </Button>
          </div>
        </div>

        {/* Topics + Metadata Row */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E1F25] pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {problem.topics.map((t) => (
              <Link
                key={t.id}
                to={`/problems?topic=${encodeURIComponent(t.slug)}`}
                className="rounded-[2px] border border-[#292A30] bg-[#15161A] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA] hover:border-[#5278E8] hover:text-[#F4F4F5]"
              >
                {t.name}
              </Link>
            ))}
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-[#71717A]">
            <span>Attempts: {problem.attempts.length}</span>
            <span>Notes: {problem.comments.length}</span>
            <span>Last Solved: {formatShortDate(problem.lastSolvedAt)}</span>
          </div>
        </div>
        {analyzeProblem.error && (
          <div className="mt-2 rounded-[4px] border border-red-500/30 bg-red-500/10 px-3 py-1.5 font-mono text-[11px] text-red-400">
            AI Error: {(analyzeProblem.error as Error).message}
          </div>
        )}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 divide-y divide-[#292A30] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: Attempts + Comments */}
        <div className="lg:col-span-8 divide-y divide-[#292A30]">
          {/* Attempt History */}
          <section>
            <div className="flex items-center justify-between border-b border-[#292A30] bg-[#101114] px-4 py-2">
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-[#5278E8]" />
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider">
                  Attempt History ({problem.attempts.length})
                </span>
              </div>
              <Button size="xs" onClick={() => setAttemptOpen(true)}>
                <Plus className="h-3 w-3" /> New Attempt
              </Button>
            </div>
            {problem.attempts.length === 0 ? (
              <div className="px-4 py-6 font-mono text-[11px] text-[#71717A]">
                No attempts recorded yet. Log an attempt to track time phases and independence.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#292A30] bg-[#0D0E11] font-mono text-[10px] uppercase text-[#71717A]">
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Outcome</th>
                      <th className="px-3 py-2">Mode</th>
                      <th className="px-3 py-2">Sub</th>
                      <th className="px-3 py-2">R / T / C / D</th>
                      <th className="px-3 py-2">Total</th>
                      <th className="px-3 py-2">Complexity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E1F25]">
                    {problem.attempts.map((a) => (
                      <tr key={a.id} className="hover:bg-[#15161A]">
                        <td className="px-3 py-2 font-mono text-[11px] text-[#A1A1AA]">
                          {formatShortDate(a.attemptedAt)}
                        </td>
                        <td className="px-3 py-2">
                          <OutcomeBadge outcome={a.outcome} />
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          <span className={a.solvedIndependently ? 'text-emerald-400' : 'text-amber-400'}>
                            {a.solvedIndependently ? 'Independent' : a.solvingMode.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-[#A1A1AA]">
                          {a.submitCount}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-[#71717A]">
                          {a.readingTimeMin ?? '-'} / {a.thinkingTimeMin ?? '-'} / {a.codingTimeMin ?? '-'} /{' '}
                          {a.debugTimeMin ?? '-'}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-[#F4F4F5]">
                          {formatMinutes(a.totalTimeMin)}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[#71717A]">
                          {a.timeComplexity || a.spaceComplexity
                            ? `${a.timeComplexity ?? '—'} · ${a.spaceComplexity ?? '—'}`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Comments — Learning Evidence */}
          <section>
            <div className="flex items-center justify-between border-b border-[#292A30] bg-[#101114] px-4 py-2">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-3.5 w-3.5 text-[#5278E8]" />
                <span className="font-mono text-[11px] font-medium uppercase tracking-wider">
                  Learning Evidence & Comments ({problem.comments.length})
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#71717A]">
                Append-only user observations
              </span>
            </div>

            {/* New Comment Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!commentText.trim()) return;
                addComment.mutate({
                  problemId,
                  category: commentCategory,
                  content: commentText.trim(),
                });
              }}
              className="border-b border-[#292A30] bg-[#0D0E11] p-4"
            >
              <Textarea
                rows={3}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Record what you thought, what failed, why you missed the pattern, or what clicked..."
              />
              <div className="mt-2 flex items-center justify-between">
                <SelectInput
                  value={commentCategory}
                  onChange={(e) => setCommentCategory(e.target.value)}
                >
                  <option value="APPROACH">Approach</option>
                  <option value="MISTAKE">Mistake</option>
                  <option value="INSIGHT">Insight</option>
                  <option value="COMPLEXITY">Complexity</option>
                  <option value="REVIEW">Review</option>
                  <option value="GENERAL">General</option>
                </SelectInput>
                <Button type="submit" size="sm" variant="primary" disabled={addComment.isPending || !commentText.trim()}>
                  Save Note
                </Button>
              </div>
            </form>

            <div className="divide-y divide-[#1E1F25]">
              {problem.comments.length === 0 ? (
                <div className="px-4 py-6 font-mono text-[11px] text-[#71717A]">
                  No comments yet for this problem.
                </div>
              ) : (
                problem.comments.map((c) => (
                  <div key={c.id} className="group px-4 py-3 hover:bg-[#15161A]/60">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-[10px]">
                        <span className="rounded-[2px] border border-[#292A30] bg-[#15161A] px-1.5 py-0.5 text-[#A1A1AA]">
                          {c.category}
                        </span>
                        <span className="text-[#71717A]">{c.source}</span>
                        <span className="text-[#52525B]">{formatShortDate(c.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommentId(c.id);
                            setEditingCommentText(c.content);
                          }}
                          className="font-mono text-[10px] text-[#71717A] hover:text-[#F4F4F5]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteComment.mutate(c.id)}
                          title="Delete comment"
                          className="text-[#71717A] hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {editingCommentId === c.id ? (
                      <div className="mt-2 space-y-2">
                        <Textarea
                          rows={2}
                          value={editingCommentText}
                          onChange={(e) => setEditingCommentText(e.target.value)}
                        />
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => setEditingCommentId(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="xs"
                            variant="primary"
                            disabled={updateComment.isPending || !editingCommentText.trim()}
                            onClick={() =>
                              updateComment.mutate({
                                commentId: c.id,
                                content: editingCommentText.trim(),
                              })
                            }
                          >
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-[#E4E4E7]">
                        {c.content}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right: AI Insights + Reviews + Related Problems */}
        <div className="lg:col-span-4 divide-y divide-[#292A30]">
          {/* AI Extracted Signals */}
          <section>
            <div className="border-b border-[#292A30] bg-[#101114] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider">
              AI Signals ({problem.insights.length})
            </div>
            <div className="divide-y divide-[#1E1F25]">
              {problem.insights.length === 0 ? (
                <div className="px-4 py-5 font-mono text-[11px] text-[#71717A]">
                  No AI signals yet. Click "AI Analyze" to extract patterns & mistakes via Gemini CLI.
                </div>
              ) : (
                problem.insights.map((ins) => (
                  <div key={ins.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-[#7A9AF2]">{ins.category}</span>
                      <span className="font-mono text-[10px] text-[#71717A]">{ins.reviewState}</span>
                    </div>
                    <div className="mt-1 text-[12px] font-medium text-[#F4F4F5]">{ins.title}</div>
                    <p className="mt-1 text-[11px] text-[#A1A1AA]">{ins.description}</p>
                    {ins.reviewState === 'PENDING' && (
                      <div className="mt-2 flex items-center gap-1.5">
                        <Button
                          size="xs"
                          variant="primary"
                          onClick={() => reviewInsight.mutate({ insightId: ins.id, reviewState: 'ACCEPTED' })}
                        >
                          <Check className="h-3 w-3" /> Accept
                        </Button>
                        <Button
                          size="xs"
                          variant="danger"
                          onClick={() => reviewInsight.mutate({ insightId: ins.id, reviewState: 'REJECTED' })}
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

          {/* Review History */}
          <section>
            <div className="border-b border-[#292A30] bg-[#101114] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider">
              Review History ({problem.reviews.length})
            </div>
            <div className="divide-y divide-[#1E1F25]">
              {problem.reviews.length === 0 ? (
                <div className="px-4 py-5 font-mono text-[11px] text-[#71717A]">
                  No reviews logged yet.
                </div>
              ) : (
                problem.reviews.map((rev) => (
                  <div key={rev.id} className="px-4 py-2.5">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-emerald-400">{rev.status}</span>
                      <span className="text-[#71717A]">{formatShortDate(rev.completedAt ?? rev.scheduledFor)}</span>
                    </div>
                    {rev.notes && <p className="mt-1 text-[12px] text-[#A1A1AA]">{rev.notes}</p>}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Related Problems */}
          <section>
            <div className="border-b border-[#292A30] bg-[#101114] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider">
              Related Problems
            </div>
            <div className="divide-y divide-[#1E1F25]">
              {problem.relatedProblems.map((rp) => (
                <Link
                  key={rp.id}
                  to={`/problems/${rp.id}`}
                  className="flex items-center justify-between px-4 py-2 hover:bg-[#15161A]"
                >
                  <span className="truncate text-[12px] text-[#E4E4E7]">{rp.title}</span>
                  <DifficultyText difficulty={rp.difficulty} />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Log Attempt Modal */}
      <Modal
        open={attemptOpen}
        onOpenChange={setAttemptOpen}
        title="Log Problem Attempt"
        description="Record solving mode, timing breakdown, and complexity."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addAttempt.mutate({
              problemId,
              outcome: attemptForm.outcome,
              solvingMode: attemptForm.solvingMode,
              solvedIndependently: attemptForm.solvedIndependently,
              usedHints: attemptForm.solvingMode === 'HINT_ASSISTED',
              usedEditorial: attemptForm.solvingMode === 'EDITORIAL_ASSISTED',
              submitCount: Number.parseInt(attemptForm.submitCount, 10) || 1,
              readingTimeMin: attemptForm.readingTimeMin ? Number.parseInt(attemptForm.readingTimeMin, 10) : null,
              thinkingTimeMin: attemptForm.thinkingTimeMin ? Number.parseInt(attemptForm.thinkingTimeMin, 10) : null,
              codingTimeMin: attemptForm.codingTimeMin ? Number.parseInt(attemptForm.codingTimeMin, 10) : null,
              debugTimeMin: attemptForm.debugTimeMin ? Number.parseInt(attemptForm.debugTimeMin, 10) : null,
              timeComplexity: attemptForm.timeComplexity || null,
              spaceComplexity: attemptForm.spaceComplexity || null,
              confidence: Number.parseInt(attemptForm.confidence, 10) || null,
              lessonsLearned: attemptForm.lessonsLearned || null,
              markForReview: attemptForm.markForReview,
            });
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">Outcome</label>
              <SelectInput
                className="w-full"
                value={attemptForm.outcome}
                onChange={(e) => setAttemptForm((f) => ({ ...f, outcome: e.target.value }))}
              >
                <option value="ACCEPTED">AC (Accepted)</option>
                <option value="WRONG_ANSWER">WA (Wrong Answer)</option>
                <option value="COULD_NOT_SOLVE">CS (Could Not Solve)</option>
                <option value="TIME_LIMIT_EXCEEDED">TLE</option>
                <option value="PARTIAL">Partial</option>
              </SelectInput>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">Solving Mode</label>
              <SelectInput
                className="w-full"
                value={attemptForm.solvingMode}
                onChange={(e) =>
                  setAttemptForm((f) => ({
                    ...f,
                    solvingMode: e.target.value,
                    solvedIndependently: e.target.value === 'INDEPENDENT' || e.target.value === 'REATTEMPT',
                  }))
                }
              >
                <option value="INDEPENDENT">Independent</option>
                <option value="HINT_ASSISTED">Hint-assisted</option>
                <option value="EDITORIAL_ASSISTED">Editorial-assisted</option>
                <option value="SOLUTION_REVIEW">Solution review</option>
                <option value="REATTEMPT">Reattempt</option>
              </SelectInput>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] text-[#A1A1AA]">Submits</label>
              <Input
                type="number"
                min={0}
                value={attemptForm.submitCount}
                onChange={(e) => setAttemptForm((f) => ({ ...f, submitCount: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] text-[#A1A1AA]">Read (m)</label>
              <Input
                type="number"
                min={0}
                value={attemptForm.readingTimeMin}
                onChange={(e) => setAttemptForm((f) => ({ ...f, readingTimeMin: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] text-[#A1A1AA]">Think (m)</label>
              <Input
                type="number"
                min={0}
                value={attemptForm.thinkingTimeMin}
                onChange={(e) => setAttemptForm((f) => ({ ...f, thinkingTimeMin: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] text-[#A1A1AA]">Code (m)</label>
              <Input
                type="number"
                min={0}
                value={attemptForm.codingTimeMin}
                onChange={(e) => setAttemptForm((f) => ({ ...f, codingTimeMin: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] text-[#A1A1AA]">Debug (m)</label>
              <Input
                type="number"
                min={0}
                value={attemptForm.debugTimeMin}
                onChange={(e) => setAttemptForm((f) => ({ ...f, debugTimeMin: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] text-[#A1A1AA]">Time Complexity</label>
              <Input
                placeholder="O(n log n)"
                value={attemptForm.timeComplexity}
                onChange={(e) => setAttemptForm((f) => ({ ...f, timeComplexity: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] text-[#A1A1AA]">Space Complexity</label>
              <Input
                placeholder="O(n)"
                value={attemptForm.spaceComplexity}
                onChange={(e) => setAttemptForm((f) => ({ ...f, spaceComplexity: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <label className="flex items-center gap-2 text-[12px] text-[#A1A1AA]">
              <input
                type="checkbox"
                checked={attemptForm.solvedIndependently}
                onChange={(e) => setAttemptForm((f) => ({ ...f, solvedIndependently: e.target.checked }))}
                className="accent-[#5278E8]"
              />
              Solved independently
            </label>
            <label className="flex items-center gap-2 text-[12px] text-[#A1A1AA]">
              <input
                type="checkbox"
                checked={attemptForm.markForReview}
                onChange={(e) => setAttemptForm((f) => ({ ...f, markForReview: e.target.checked }))}
                className="accent-[#5278E8]"
              />
              Flag for Revisit
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setAttemptOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={addAttempt.isPending}>
              {addAttempt.isPending ? 'Saving...' : 'Save Attempt'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log Review Modal */}
      <Modal
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        title="Log Problem Review"
        description="Completing a review clears the Revisit flag and updates your confidence."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            addReview.mutate({
              problemId,
              status: reviewForm.status,
              confidenceAfter: Number.parseInt(reviewForm.confidenceAfter, 10),
              notes: reviewForm.notes || null,
            });
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">Status</label>
              <SelectInput
                className="w-full"
                value={reviewForm.status}
                onChange={(e) => setReviewForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="COMPLETED">Completed (Clear Revisit)</option>
                <option value="PENDING">Schedule Pending Review</option>
              </SelectInput>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">Confidence (1-5)</label>
              <SelectInput
                className="w-full"
                value={reviewForm.confidenceAfter}
                onChange={(e) => setReviewForm((f) => ({ ...f, confidenceAfter: e.target.value }))}
              >
                <option value="1">1 — Still unclear</option>
                <option value="2">2 — Shaky</option>
                <option value="3">3 — Moderate</option>
                <option value="4">4 — Solid</option>
                <option value="5">5 — Mastered</option>
              </SelectInput>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">Notes</label>
            <Textarea
              rows={3}
              value={reviewForm.notes}
              onChange={(e) => setReviewForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Did you recognize the pattern faster this time?"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setReviewOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={addReview.isPending}>
              Save Review
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
