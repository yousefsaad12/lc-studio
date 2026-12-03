import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  Database,
  MessageSquare,
  Network,
  RotateCcw,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  Button,
  Card,
  DifficultyText,
  EmptyState,
  OutcomeBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/primitives';
import { formatMinutes, formatShortDate } from '@/lib/utils';

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: [0.16, 1, 0.3, 1] as const },
  }),
};

export function DashboardPage() {
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.getDashboard,
  });

  if (isLoading) {
    return (
      <div className="px-6 py-16 font-mono text-[13px] text-[#71717A] sm:px-10">
        Loading workspace telemetry from SQLite...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8">
        <EmptyState
          title="Unable to load workspace"
          description={(error as Error)?.message || 'Make sure the local API server is running on port 3001.'}
        />
      </div>
    );
  }

  const {
    overview,
    performance,
    byDifficulty,
    weakTopics,
    commentPatterns,
    recentAttempts,
    recentComments,
    reviewBacklog,
  } = data;

  const featureHub = [
    {
      to: '/problems',
      icon: Database,
      title: 'Problem Tracker',
      metric: `${overview.totalProblems} problems`,
      desc: 'Spreadsheet-grade TanStack table with inline edits, R/T/C/D time phases, and NeetCode 250 backlog.',
    },
    {
      to: '/analytics',
      icon: BarChart3,
      title: 'Learning Analytics',
      metric: `${performance.independentRate ?? 0}% independent`,
      desc: 'Evidence-based mastery by difficulty, topic weakness signals, and time-phase breakdowns.',
    },
    {
      to: '/graph',
      icon: Network,
      title: 'Knowledge Graph',
      metric: `${overview.totalComments} evidence notes`,
      desc: 'Interactive React Flow map linking problems, patterns, data structures, and recurring mistakes.',
    },
    {
      to: '/revisits',
      icon: RotateCcw,
      title: 'Revisit To-Do List',
      metric: `${overview.needsReview} queued`,
      desc: 'Schedule failed or tricky problems for +7 day retries and check them off once solved solo.',
    },
  ];

  return (
    <div className="flex flex-col">
      {/* HERO SECTION — db-studio signature architectural aesthetic */}
      <section className="relative overflow-hidden border-b border-[#1E2028] px-6 py-14 sm:px-12 sm:py-20">
        <div className="studio-grid-bg pointer-events-none absolute inset-0" />

        <div className="relative z-10 max-w-3xl">
          {/* Status / Release Pill (like db-studio "v2.2.1 Faster Linux launch ->") */}
          <motion.div
            custom={0}
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className="mb-6 inline-flex"
          >
            <Link
              to="/problems"
              className="group inline-flex items-center gap-2.5 rounded-[6px] border border-[#262832] bg-[#0C0D10]/90 px-2.5 py-1 font-mono text-[12px] transition-colors hover:border-[#3A3E4E]"
            >
              <span className="rounded-[4px] bg-[#5278E8]/20 px-1.5 py-0.5 text-[11px] font-medium text-[#7A9AF2]">
                {overview.accepted} AC
              </span>
              <span className="text-[#A1A1AA] group-hover:text-[#F4F4F5]">
                {overview.totalProblems} problems synced · LeetCode (1) + NeetCode 250
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[#71717A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#F4F4F5]" />
            </Link>
          </motion.div>

          {/* Split-contrast Display Headline */}
          <motion.h1
            custom={1}
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className="font-mono text-[36px] font-bold leading-[1.12] tracking-tight sm:text-[52px]"
          >
            <span className="text-[#F4F4F5]">Every problem.</span>{' '}
            <span className="text-[#71717A]">One studio</span>
          </motion.h1>

          {/* Monospace Subtitle */}
          <motion.p
            custom={2}
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className="mt-5 max-w-2xl font-mono text-[14px] leading-relaxed text-[#8B8D98] sm:text-[15px]"
          >
            Measure real algorithmic mastery—not just solved counts. Track reading, thinking,
            coding, and debug times, log learning evidence, explore your knowledge graph, and
            schedule spaced-repetition revisits from one keyboard-first workspace.
          </motion.p>

          {/* Interactive shadcn/ui Radix Tabs Terminal Box (db-studio style) */}
          <motion.div
            custom={3}
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className="mt-8 max-w-2xl overflow-hidden rounded-[8px] border border-[#262832] bg-[#0A0B0E]/95"
          >
            <Tabs defaultValue="stats">
              <TabsList className="w-full justify-start bg-[#0C0D10]">
                <TabsTrigger value="stats">overview</TabsTrigger>
                <TabsTrigger value="revisit">revisit ({overview.needsReview})</TabsTrigger>
                <TabsTrigger value="weak">weak-topics ({weakTopics.length})</TabsTrigger>
                <TabsTrigger value="mistakes">mistakes ({commentPatterns.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="stats" className="p-4 font-mono text-[13px]">
                <div className="flex items-center gap-2 text-[#71717A]">
                  <Terminal className="h-3.5 w-3.5 text-[#5278E8]" />
                  <span>$ lc-studio status --evidence</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <div className="text-[11px] text-[#71717A]">SOLVED / AC</div>
                    <div className="mt-0.5 text-[18px] font-semibold text-emerald-400 tabular-nums">
                      {overview.accepted}
                      <span className="text-[12px] font-normal text-[#71717A]">/{overview.totalProblems}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#71717A]">INDEPENDENT</div>
                    <div className="mt-0.5 text-[18px] font-semibold text-[#7A9AF2] tabular-nums">
                      {performance.independentRate !== null ? `${performance.independentRate}%` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#71717A]">AVG AC TIME</div>
                    <div className="mt-0.5 text-[18px] font-semibold text-[#F4F4F5] tabular-nums">
                      {performance.timeBreakdown.acAvgTotalMin !== null
                        ? `${performance.timeBreakdown.acAvgTotalMin}m`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#71717A]">REVISIT QUEUE</div>
                    <div className="mt-0.5 text-[18px] font-semibold text-amber-400 tabular-nums">
                      {overview.needsReview}
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="revisit" className="divide-y divide-[#181920] px-4 py-2 font-mono text-[12px]">
                {reviewBacklog.slice(0, 4).map((p: any) => (
                  <Link
                    key={p.id}
                    to={`/problems/${p.id}`}
                    className="flex items-center justify-between py-2 text-[#D4D4D8] hover:text-white"
                  >
                    <span className="truncate">{p.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <DifficultyText difficulty={p.difficulty} />
                      <OutcomeBadge outcome={p.latestAttempt?.outcome} />
                    </div>
                  </Link>
                ))}
              </TabsContent>

              <TabsContent value="weak" className="divide-y divide-[#181920] px-4 py-2 font-mono text-[12px]">
                {weakTopics.length === 0 ? (
                  <div className="py-3 text-[#71717A]">All tracked topics are currently stable.</div>
                ) : (
                  weakTopics.slice(0, 4).map((t: any) => (
                    <Link
                      key={t.slug}
                      to={`/problems?topic=${encodeURIComponent(t.slug)}`}
                      className="flex items-center justify-between py-2 text-[#D4D4D8] hover:text-white"
                    >
                      <span>{t.name}</span>
                      <span className="text-amber-400">
                        {t.independentRate ?? 0}% self · {t.needsReview} revisit
                      </span>
                    </Link>
                  ))
                )}
              </TabsContent>

              <TabsContent value="mistakes" className="divide-y divide-[#181920] px-4 py-2 font-mono text-[12px]">
                {commentPatterns.slice(0, 3).map((cp: any) => (
                  <div key={cp.key} className="flex items-center justify-between py-2">
                    <span className="text-[#D4D4D8]">{cp.label}</span>
                    <span className="text-amber-400">{cp.count} notes</span>
                  </div>
                ))}
              </TabsContent>
            </Tabs>
          </motion.div>

          {/* Primary & Secondary Hero CTAs (exact db-studio white + dark bordered button pair) */}
          <motion.div
            custom={4}
            initial="hidden"
            animate="visible"
            variants={fadeUp}
            className="mt-7 flex flex-wrap items-center gap-3"
          >
            <Button size="lg" variant="cta" onClick={() => navigate('/problems')}>
              <Database className="h-4 w-4" />
              Open Problem Tracker
            </Button>
            <Button size="lg" variant="secondary" onClick={() => navigate('/graph')}>
              <Network className="h-4 w-4 text-[#7A9AF2]" />
              Explore Knowledge Graph
            </Button>
            <Button size="lg" variant="secondary" onClick={() => navigate('/revisits')}>
              <RotateCcw className="h-4 w-4 text-[#7A9AF2]" />
              Revisit To-Do List
            </Button>
          </motion.div>
        </div>
      </section>

      {/* WORKSPACE MODULES — 4 Clear Animated Cards */}
      <section className="border-b border-[#1E2028] px-6 py-10 sm:px-12">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Workspace Modules
          </h2>
          <span className="font-mono text-[11px] text-[#71717A]">
            All data backed by local SQLite
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featureHub.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.to}
                custom={idx}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, margin: '-40px' }}
                variants={fadeUp}
              >
                <Link
                  to={item.to}
                  className="group flex h-full flex-col justify-between rounded-[8px] border border-[#22242C] bg-[#0C0D10] p-5 transition-all duration-150 hover:border-[#3A3E4E] hover:bg-[#111318]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#262832] bg-[#14161C] text-[#7A9AF2] transition-colors group-hover:border-[#5278E8]/50">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-mono text-[11px] text-[#71717A]">{item.metric}</span>
                    </div>
                    <h3 className="mt-4 text-[15px] font-semibold text-[#F4F4F5] group-hover:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#8B8D98]">
                      {item.desc}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center gap-1 font-mono text-[11px] text-[#7A9AF2]">
                    Open <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* LIVE LEARNING PULSE — Difficulty Progress + Revisit Backlog + Recent Notes */}
      <section className="px-6 py-10 sm:px-12">
        {/* Difficulty Progress Strip */}
        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {byDifficulty.map((d: any) => {
            const pct = Math.min(100, d.completionPct);
            const barColor =
              d.difficulty === 'EASY'
                ? 'bg-emerald-400'
                : d.difficulty === 'HARD'
                  ? 'bg-red-400'
                  : 'bg-amber-400';
            return (
              <Card key={d.difficulty} className="p-4">
                <div className="flex items-center justify-between">
                  <DifficultyText difficulty={d.difficulty} />
                  <span className="font-mono text-[12px] tabular-nums text-[#F4F4F5]">
                    {d.accepted} / {d.total}{' '}
                    <span className="text-[#71717A]">({d.completionPct}%)</span>
                  </span>
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#181A20]">
                  <motion.div
                    initial={{ width: 0 }}
                    whileInView={{ width: `${pct}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    className={`h-full rounded-full ${barColor}`}
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] text-[#71717A]">
                  <span>Self: {d.independentRate ?? '—'}%</span>
                  <span>Avg: {d.avgTotalTimeMin !== null ? `${d.avgTotalTimeMin}m` : '—'}</span>
                </div>
              </Card>
            );
          })}
        </div>

        {/* 2-Column Live Activity */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Revisit Backlog */}
          <Card className="lg:col-span-7 overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#22242C] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-amber-400" />
                <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#F4F4F5]">
                  Priority Revisit Queue
                </span>
              </div>
              <Link
                to="/problems?needsReview=true"
                className="font-mono text-[12px] text-[#7A9AF2] hover:underline"
              >
                View all ({overview.needsReview}) →
              </Link>
            </div>
            <div className="divide-y divide-[#181920]">
              {reviewBacklog.slice(0, 6).map((p: any) => (
                <Link
                  key={p.id}
                  to={`/problems/${p.id}`}
                  className="flex items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-[#14161C]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12px] text-[#71717A]">
                        {p.leetcodeNumber ? `#${p.leetcodeNumber}` : `ID:${p.id}`}
                      </span>
                      <span className="truncate text-[13px] font-medium text-[#F4F4F5]">
                        {p.title}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {p.topics.slice(0, 3).map((t: any) => (
                        <span
                          key={t.id}
                          className="rounded-[4px] border border-[#22242C] bg-[#14161C] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA]"
                        >
                          {t.name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <DifficultyText difficulty={p.difficulty} />
                    <OutcomeBadge outcome={p.latestAttempt?.outcome} />
                    <span className="font-mono text-[12px] tabular-nums text-[#71717A]">
                      {formatMinutes(p.latestAttempt?.totalTimeMin)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </Card>

          {/* Right: Recent Attempts & Mistakes */}
          <div className="space-y-6 lg:col-span-5">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#22242C] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#5278E8]" />
                  <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#F4F4F5]">
                    Recent Attempts
                  </span>
                </div>
                <Link to="/problems" className="font-mono text-[12px] text-[#7A9AF2] hover:underline">
                  Table →
                </Link>
              </div>
              <div className="divide-y divide-[#181920]">
                {recentAttempts.slice(0, 5).map((a: any) => (
                  <Link
                    key={a.id}
                    to={`/problems/${a.problem.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-[#14161C]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <OutcomeBadge outcome={a.outcome} />
                      <span className="truncate text-[13px] text-[#E4E4E7]">{a.problem.title}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#71717A]">
                      {formatShortDate(a.attemptedAt)}
                    </span>
                  </Link>
                ))}
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#22242C] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#F4F4F5]">
                    Recurring Mistakes
                  </span>
                </div>
                <Link to="/analytics" className="font-mono text-[12px] text-[#7A9AF2] hover:underline">
                  Evidence →
                </Link>
              </div>
              <div className="divide-y divide-[#181920]">
                {commentPatterns.slice(0, 3).map((cp: any) => (
                  <div key={cp.key} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[#F4F4F5]">{cp.label}</span>
                      <span className="rounded-[4px] border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-400">
                        {cp.count} notes
                      </span>
                    </div>
                    {cp.evidence[0] && (
                      <p className="mt-1 line-clamp-1 text-[12px] text-[#71717A]">
                        “{cp.evidence[0].excerpt}”
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>

        {/* Recent Learning Notes Strip */}
        {recentComments.length > 0 && (
          <Card className="mt-6 overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#22242C] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#7A9AF2]" />
                <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-[#F4F4F5]">
                  Latest Learning Notes
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 divide-y divide-[#181920] md:grid-cols-2 md:divide-x md:divide-y-0">
              {recentComments.slice(0, 4).map((c: any) => (
                <Link
                  key={c.id}
                  to={`/problems/${c.problem.id}`}
                  className="block p-4 transition-colors hover:bg-[#14161C]"
                >
                  <div className="font-mono text-[11px] text-[#7A9AF2]">{c.problem.title}</div>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#D4D4D8]">
                    {c.content}
                  </p>
                </Link>
              ))}
            </div>
          </Card>
        )}
      </section>
    </div>
  );
}
