export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let payload: ApiErrorPayload | null = null;
    try {
      payload = (await res.json()) as ApiErrorPayload;
    } catch {
      // ignore non-json
    }
    throw new Error(payload?.error?.message || `Request failed (${res.status})`);
  }

  const json = (await res.json()) as { data: T };
  return json.data;
}

export interface TopicItem {
  id: number;
  name: string;
  slug: string;
  category: string;
  problemCount?: number;
}

export interface AttemptItem {
  id: number;
  problemId: number;
  attemptedAt: string | null;
  outcome: string;
  solvingMode: string;
  solvedIndependently: boolean;
  usedHints: boolean;
  usedEditorial: boolean;
  submitCount: number;
  readingTimeMin: number | null;
  thinkingTimeMin: number | null;
  codingTimeMin: number | null;
  debugTimeMin: number | null;
  totalTimeMin: number | null;
  initialApproach: string | null;
  finalApproach: string | null;
  timeComplexity: string | null;
  spaceComplexity: string | null;
  confidence: number | null;
  lessonsLearned: string | null;
  createdAt: string;
  problem?: { id: number; leetcodeNumber: number | null; title: string; difficulty: string; status: string };
}

export interface CommentItem {
  id: number;
  problemId: number;
  attemptId: number | null;
  category: string;
  content: string;
  source: string;
  createdAt: string;
  updatedAt: string;
  problem?: { id: number; leetcodeNumber: number | null; title: string; difficulty?: string };
  attempt?: { id: number; outcome: string; attemptedAt: string | null } | null;
}

export interface ReviewItem {
  id: number;
  problemId: number;
  scheduledFor: string | null;
  completedAt: string | null;
  status: string;
  outcome: string | null;
  confidenceBefore: number | null;
  confidenceAfter: number | null;
  notes: string | null;
  createdAt: string;
}

export interface InsightItem {
  id: number;
  aiRunId: number | null;
  problemId: number | null;
  commentId: number | null;
  category: string;
  title: string;
  description: string;
  confidence: number | null;
  evidenceJson: string | null;
  provider: string | null;
  reviewState: string;
  createdAt: string;
  problem?: { id: number; leetcodeNumber: number | null; title: string } | null;
  comment?: { id: number; content: string } | null;
}

export interface ProblemListItem {
  id: number;
  slug: string;
  leetcodeNumber: number | null;
  title: string;
  originalTitle: string | null;
  leetcodeUrl: string | null;
  difficulty: string;
  status: string;
  needsReview: boolean;
  confidence: number | null;
  nextReviewAt: string | null;
  lastAttemptedAt: string | null;
  lastSolvedAt: string | null;
  needsMetadata: boolean;
  topics: TopicItem[];
  latestAttempt: AttemptItem | null;
  latestComment: CommentItem | null;
  attemptCount: number;
  commentCount: number;
  reviewCount: number;
  insightCount: number;
}

export interface ProblemDetail extends Omit<ProblemListItem, 'latestAttempt' | 'latestComment' | 'attemptCount' | 'commentCount' | 'reviewCount' | 'insightCount'> {
  attempts: AttemptItem[];
  comments: CommentItem[];
  reviews: ReviewItem[];
  insights: InsightItem[];
  relatedProblems: Array<{
    id: number;
    leetcodeNumber: number | null;
    title: string;
    difficulty: string;
    status: string;
    needsReview: boolean;
  }>;
}

export interface WeeklyAnalyticsData {
  week: {
    weekStart: string;
    weekEnd: string;
    prevWeekStart: string;
    nextWeekStart: string;
    isCurrentWeek: boolean;
    hasNextWeek: boolean;
  };
  availableWeeks: Array<{
    weekStart: string;
    weekEnd: string;
    attemptCount: number;
    problemCount: number;
    acceptedCount: number;
    failedCount: number;
  }>;
  summary: {
    attemptCount: number;
    uniqueProblemCount: number;
    acceptedCount: number;
    failedCount: number;
    solvedProblemsCount: number;
    assistedCount: number;
    acRate: number | null;
    independentRate: number | null;
    firstSubmitAcRate: number | null;
    totalTimeMin: number;
    avgTotalMin: number | null;
    avgReadingMin: number | null;
    avgThinkingMin: number | null;
    avgCodingMin: number | null;
    avgDebugMin: number | null;
    avgSubmitCount: number | null;
    revisitCount: number;
    notesWrittenCount: number;
    dominantPhase: string | null;
  };
  previousWeek: {
    attemptCount: number;
    acRate: number | null;
    independentRate: number | null;
    avgTotalMin: number | null;
    deltas: {
      attemptCount: number;
      acRate: number | null;
      independentRate: number | null;
      avgTotalMin: number | null;
    };
  };
  dailyActivity: Array<{
    date: string;
    day: string;
    independentAc: number;
    assistedAc: number;
    failed: number;
    totalAttempts: number;
    totalTimeMin: number;
  }>;
  timePhases: Array<{
    phase: string;
    avgMin: number;
    totalMin: number;
    sharePct: number;
  }>;
  byDifficulty: Array<{
    difficulty: string;
    attempts: number;
    accepted: number;
    failed: number;
    independentRate: number | null;
    avgTotalMin: number | null;
  }>;
  topicBreakdown: Array<{
    topicId: number;
    name: string;
    slug: string;
    problemCount: number;
    attemptCount: number;
    acceptedCount: number;
    failedCount: number;
    assistedCount: number;
    revisitCount: number;
    acRate: number;
    independentRate: number;
    avgTotalMin: number | null;
    avgThinkingMin: number | null;
    avgDebugMin: number | null;
    avgSubmits: number | null;
    gapScore: number;
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
    reasons: string[];
    problems: Array<{
      id: number;
      leetcodeNumber: number | null;
      title: string;
      difficulty: string;
      outcome: string;
      totalTimeMin: number | null;
      needsReview: boolean;
    }>;
  }>;
  gaps: {
    topics: WeeklyAnalyticsData['topicBreakdown'];
    process: Array<{
      key: string;
      severity: 'HIGH' | 'MEDIUM';
      title: string;
      evidence: string;
      recommendation: string;
    }>;
    mistakes: Array<{
      key: string;
      label: string;
      tip: string;
      count: number;
      evidence: Array<{
        commentId: number;
        problemId: number;
        problemTitle: string;
        leetcodeNumber: number | null;
        excerpt: string;
      }>;
    }>;
  };
  hardestProblems: Array<{
    id: number;
    leetcodeNumber: number | null;
    title: string;
    difficulty: string;
    status: string;
    needsReview: boolean;
    nextReviewAt: string | null;
    retriedAndFixed: boolean;
    topics: Array<{ name: string; slug: string }>;
    attemptCount: number;
    latestAttemptAt: string | null;
    latestOutcome: string;
    solvedIndependently: boolean;
    submitCount: number;
    readingTimeMin: number | null;
    thinkingTimeMin: number | null;
    codingTimeMin: number | null;
    debugTimeMin: number | null;
    totalTimeMin: number | null;
    frictionScore: number;
    frictionReasons: string[];
    latestNote: string | null;
  }>;
  practicePlan: {
    revisitThisWeek: Array<{
      id: number;
      leetcodeNumber: number | null;
      title: string;
      difficulty: string;
      topics: Array<{ name: string; slug: string }>;
      frictionScore: number;
      frictionReasons: string[];
      nextReviewAt: string | null;
      retriedAndFixed: boolean;
      action: string;
    }>;
    recommendedNext: Array<{
      id: number;
      leetcodeNumber: number | null;
      title: string;
      difficulty: string;
      status: string;
      nextReviewAt: string | null;
      matchedGapTopics: string[];
      reason: string;
    }>;
  };
  weeklyNotes: {
    totalNotes: number;
    trippedPoints: Array<{
      commentId: number;
      problemId: number;
      leetcodeNumber: number | null;
      problemTitle: string;
      difficulty: string;
      text: string;
    }>;
    rememberPoints: Array<{
      commentId: number;
      problemId: number;
      leetcodeNumber: number | null;
      problemTitle: string;
      difficulty: string;
      text: string;
    }>;
    entries: Array<{
      commentId: number;
      problemId: number;
      leetcodeNumber: number | null;
      problemTitle: string;
      difficulty: string;
      outcome: string;
      topics: string[];
      category: string;
      idea: string | null;
      keyFormula: string | null;
      whereITripped: string[];
      remember: string[];
      rawContent: string;
      createdAt: string;
    }>;
    problemsMissingNotes: Array<{
      id: number;
      leetcodeNumber: number | null;
      title: string;
      difficulty: string;
      outcome: string;
    }>;
  };
  problems: WeeklyAnalyticsData['hardestProblems'];
}

export interface RevisitQueueItem {
  id: number;
  slug: string;
  leetcodeNumber: number | null;
  title: string;
  leetcodeUrl: string | null;
  difficulty: string;
  status: string;
  needsReview: boolean;
  confidence: number | null;
  nextReviewAt: string | null;
  lastAttemptedAt: string | null;
  lastSolvedAt: string | null;
  daysFromToday: number | null;
  topics: TopicItem[];
  latestAttempt: AttemptItem | null;
  latestComment: CommentItem | null;
  pendingReview: ReviewItem | null;
}

export interface CompletedReviewEntry extends ReviewItem {
  problem: {
    id: number;
    leetcodeNumber: number | null;
    title: string;
    difficulty: string;
    status: string;
    needsReview: boolean;
    nextReviewAt: string | null;
    lastSolvedAt: string | null;
    topics: TopicItem[];
  };
}

export interface ReviewsQueueResponse {
  reviews: ReviewItem[];
  backlog: RevisitQueueItem[];
  dueNow: RevisitQueueItem[];
  upcoming: RevisitQueueItem[];
  unscheduled: RevisitQueueItem[];
  completed: CompletedReviewEntry[];
  counts: {
    dueNow: number;
    upcoming: number;
    unscheduled: number;
    completed: number;
    totalActive: number;
  };
}

export const api = {
  // Problems
  listProblems: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return request<{
      items: ProblemListItem[];
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
    }>(`/api/problems?${qs.toString()}`);
  },
  getProblem: (id: number) => request<ProblemDetail>(`/api/problems/${id}`),
  createProblem: (payload: Record<string, unknown>) =>
    request<ProblemListItem>('/api/problems', { method: 'POST', body: JSON.stringify(payload) }),
  updateProblem: (id: number, payload: Record<string, unknown>) =>
    request<ProblemListItem>(`/api/problems/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  bulkUpdateProblems: (payload: Record<string, unknown>) =>
    request<{ updatedCount: number }>('/api/problems/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteProblem: (id: number) =>
    request<{ deleted: boolean }>(`/api/problems/${id}`, { method: 'DELETE' }),
  listTopics: () => request<TopicItem[]>('/api/problems/topics'),
  listProblemsByTopic: () => request<any[]>('/api/problems/by-topic'),

  // Attempts
  createAttempt: (payload: Record<string, unknown>) =>
    request<AttemptItem>('/api/attempts', { method: 'POST', body: JSON.stringify(payload) }),
  upsertLatestAttempt: (problemId: number, payload: Record<string, unknown>) =>
    request<AttemptItem>(`/api/attempts/latest/${problemId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAttempt: (id: number) =>
    request<{ deleted: boolean }>(`/api/attempts/${id}`, { method: 'DELETE' }),

  // Comments
  listComments: (params?: Record<string, string>) => {
    const qs = new URLSearchParams(params);
    return request<CommentItem[]>(`/api/comments?${qs.toString()}`);
  },
  createComment: (payload: Record<string, unknown>) =>
    request<CommentItem>('/api/comments', { method: 'POST', body: JSON.stringify(payload) }),
  updateComment: (id: number, payload: Record<string, unknown>) =>
    request<CommentItem>(`/api/comments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteComment: (id: number) =>
    request<{ deleted: boolean }>(`/api/comments/${id}`, { method: 'DELETE' }),

  // Reviews & Revisit Queue
  listReviews: () => request<ReviewsQueueResponse>('/api/reviews'),
  createReview: (payload: Record<string, unknown>) =>
    request<ReviewItem>('/api/reviews', { method: 'POST', body: JSON.stringify(payload) }),
  scheduleReview: (payload: { problemId: number; days?: number; scheduledFor?: string | null; notes?: string }) =>
    request<ReviewItem>('/api/reviews/schedule', { method: 'POST', body: JSON.stringify(payload) }),
  completeReview: (payload: {
    problemId: number;
    result: 'SOLVED_SOLO' | 'SOLVED_ASSISTED' | 'STILL_STRUGGLED';
    rescheduleDays?: number;
    confidenceAfter?: number | null;
    notes?: string;
  }) =>
    request<{ review: ReviewItem; problem: ProblemListItem; rescheduledFor: string | null }>(
      '/api/reviews/complete',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  dismissReview: (problemId: number) =>
    request<{ dismissed: boolean; problemId: number }>('/api/reviews/dismiss', {
      method: 'POST',
      body: JSON.stringify({ problemId }),
    }),

  // Analytics & Dashboard
  getDashboard: () => request<any>('/api/analytics/dashboard'),
  getAnalytics: () => request<any>('/api/analytics/overview'),
  getWeeklyAnalytics: (weekStart?: string) => {
    const qs = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : '';
    return request<WeeklyAnalyticsData>(`/api/analytics/weekly${qs}`);
  },

  // Knowledge Graph
  getGraph: (params: Record<string, string | boolean | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    return request<{ nodes: any[]; edges: any[] }>(`/api/graph?${qs.toString()}`);
  },
  syncGraph: () => request<{ nodesUpserted: number; edgesUpserted: number }>('/api/graph/sync', { method: 'POST' }),
  getGraphNode: (id: number) => request<any>(`/api/graph/nodes/${id}`),
  createGraphNode: (payload: Record<string, unknown>) =>
    request<any>('/api/graph/nodes', { method: 'POST', body: JSON.stringify(payload) }),
  createGraphEdge: (payload: Record<string, unknown>) =>
    request<any>('/api/graph/edges', { method: 'POST', body: JSON.stringify(payload) }),
  reviewGraphEdge: (id: number, reviewState: 'APPROVED' | 'REJECTED') =>
    request<any>(`/api/graph/edges/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewState }),
    }),

  // AI
  getAIProviders: () => request<{ providers: any[]; health: any[] }>('/api/ai/providers'),
  listAIRuns: () => request<any[]>('/api/ai/runs'),
  triggerAIAnalysis: (payload: Record<string, unknown>) =>
    request<any>('/api/ai/analyze', { method: 'POST', body: JSON.stringify(payload) }),
  listInsights: (params?: Record<string, string>) => {
    const qs = new URLSearchParams(params);
    return request<InsightItem[]>(`/api/ai/insights?${qs.toString()}`);
  },
  reviewInsight: (id: number, payload: Record<string, unknown>) =>
    request<InsightItem>(`/api/ai/insights/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  listWeeklyReports: () => request<any[]>('/api/ai/weekly-reports'),

  // Imports & Exports
  listImportBatches: () => request<any[]>('/api/imports/batches'),
  previewWorkbook: (file: File, sheet?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (sheet) fd.append('sheet', sheet);
    return request<any>('/api/imports/preview', { method: 'POST', body: fd });
  },
  commitWorkbook: (file: File, sheet?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (sheet) fd.append('sheet', sheet);
    return request<any>('/api/imports/commit', { method: 'POST', body: fd });
  },

  // Settings
  getSettings: () => request<Record<string, any>>('/api/settings'),
  saveSetting: (key: string, value: unknown) =>
    request<{ key: string; value: unknown }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ key, value }),
    }),
};
