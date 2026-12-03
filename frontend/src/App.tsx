import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardPage } from '@/features/dashboard/DashboardPage';

// Heavy pages (React Flow, Recharts, big table) are code-split so the first
// load only ships what the current page needs.
const TopicsPage = lazy(() =>
  import('@/features/topics/TopicsPage').then((m) => ({ default: m.TopicsPage }))
);
const ProblemsPage = lazy(() =>
  import('@/features/problems/ProblemsPage').then((m) => ({ default: m.ProblemsPage }))
);
const ProblemDetailPage = lazy(() =>
  import('@/features/problems/ProblemDetailPage').then((m) => ({ default: m.ProblemDetailPage }))
);
const AnalyticsPage = lazy(() =>
  import('@/features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const RevisitsPage = lazy(() =>
  import('@/features/revisits/RevisitsPage').then((m) => ({ default: m.RevisitsPage }))
);
const KnowledgeGraphPage = lazy(() =>
  import('@/features/knowledge-graph/KnowledgeGraphPage').then((m) => ({
    default: m.KnowledgeGraphPage,
  }))
);
const AIInsightsPage = lazy(() =>
  import('@/features/ai-insights/AIInsightsPage').then((m) => ({ default: m.AIInsightsPage }))
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

function PageFallback() {
  return (
    <div className="px-8 py-12 font-mono text-[13px] text-[#71717A]">Loading…</div>
  );
}

export function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/topics" element={<TopicsPage />} />
          <Route path="/problems" element={<ProblemsPage />} />
          <Route path="/problems/:id" element={<ProblemDetailPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/revisits" element={<RevisitsPage />} />
          <Route path="/graph" element={<KnowledgeGraphPage />} />
          <Route path="/ai" element={<AIInsightsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
