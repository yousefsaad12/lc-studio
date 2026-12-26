import { prisma, type Prisma } from '../../db/index.js';
import type { CreateProblemInput, UpdateProblemInput } from './problems.schema.js';
import { AppError } from '../../lib/errors.js';
import { extractSlugFromUrl, normalizeTopicName, slugify } from '../../lib/slug.js';
import {
  mapCompanyTags,
  tagProblemWithUnknownIfNeeded,
} from '../companies/companies.service.js';

export interface ListProblemsQuery {
  search?: string;
  difficulty?: string;
  status?: string;
  topic?: string;
  needsReview?: string;
  independent?: string;
  company?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export async function listProblems(query: ListProblemsQuery) {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 50));

  const where: Prisma.ProblemWhereInput = {};
  const andConditions: Prisma.ProblemWhereInput[] = [];

  if (query.search?.trim()) {
    const q = query.search.trim();
    const num = Number.parseInt(q, 10);
    const orList: Prisma.ProblemWhereInput[] = [
      { title: { contains: q } },
      { originalTitle: { contains: q } },
      { comments: { some: { content: { contains: q } } } },
      { topics: { some: { topic: { name: { contains: q } } } } },
    ];
    if (!Number.isNaN(num)) {
      orList.push({ leetcodeNumber: num });
    }
    andConditions.push({ OR: orList });
  }

  if (query.difficulty) {
    const diffs = query.difficulty.split(',').filter(Boolean);
    if (diffs.length > 0) andConditions.push({ difficulty: { in: diffs } });
  }

  if (query.status) {
    const statuses = query.status.split(',').filter(Boolean);
    if (statuses.length > 0) andConditions.push({ status: { in: statuses } });
  }

  if (query.topic) {
    const topics = query.topic.split(',').filter(Boolean);
    if (topics.length > 0) {
      andConditions.push({
        topics: { some: { topic: { slug: { in: topics.map(slugify) } } } },
      });
    }
  }

  if (query.needsReview === 'true') {
    andConditions.push({ needsReview: true });
  } else if (query.needsReview === 'false') {
    andConditions.push({ needsReview: false });
  }

  if (query.independent === 'true') {
    andConditions.push({ attempts: { some: { solvedIndependently: true } } });
  } else if (query.independent === 'false') {
    andConditions.push({ attempts: { some: { solvedIndependently: false } } });
  }

  if (query.company?.trim()) {
    andConditions.push({
      companies: { some: { company: { slug: slugify(query.company) } } },
    });
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  const sortDir = query.sortDir === 'asc' ? 'asc' : 'desc';
  let orderBy: Prisma.ProblemOrderByWithRelationInput[] = [{ updatedAt: 'desc' }];

  switch (query.sortBy) {
    case 'leetcodeNumber':
      orderBy = [{ leetcodeNumber: sortDir }, { id: sortDir }];
      break;
    case 'title':
      orderBy = [{ title: sortDir }];
      break;
    case 'difficulty':
      orderBy = [{ difficulty: sortDir }, { id: 'asc' }];
      break;
    case 'status':
      orderBy = [{ status: sortDir }, { id: 'asc' }];
      break;
    case 'lastSolvedAt':
      orderBy = [{ lastSolvedAt: sortDir }, { id: 'desc' }];
      break;
    case 'confidence':
      orderBy = [{ confidence: sortDir }, { id: 'desc' }];
      break;
    case 'createdAt':
      orderBy = [{ createdAt: sortDir }];
      break;
    default:
      orderBy = [{ lastSolvedAt: 'desc' }, { id: 'desc' }];
  }

  const [total, items] = await Promise.all([
    prisma.problem.count({ where }),
    prisma.problem.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        topics: { include: { topic: true } },
        companies: { include: { company: true } },
        attempts: {
          orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }],
          take: 1,
        },
        comments: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        _count: {
          select: { attempts: true, comments: true, reviews: true },
        },
      },
    }),
  ]);

  return {
    items: items.map((p) => ({
      ...p,
      topics: p.topics.map((t) => t.topic),
      companies: mapCompanyTags(p.companies),
      latestAttempt: p.attempts[0] ?? null,
      latestComment: p.comments[0] ?? null,
      attemptCount: p._count.attempts,
      commentCount: p._count.comments,
      reviewCount: p._count.reviews,
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

export async function getProblemDetail(id: number) {
  const problem = await prisma.problem.findUnique({
    where: { id },
    include: {
      topics: { include: { topic: true } },
      companies: { include: { company: true } },
      attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }] },
      comments: {
        orderBy: { createdAt: 'desc' },
        include: { attempt: { select: { id: true, outcome: true, attemptedAt: true } } },
      },
      reviews: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!problem) {
    throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${id} not found`);
  }

  // Find related problems sharing topics
  const topicIds = problem.topics.map((t) => t.topicId);
  const related =
    topicIds.length > 0
      ? await prisma.problem.findMany({
          where: {
            id: { not: id },
            topics: { some: { topicId: { in: topicIds } } },
          },
          take: 6,
          select: {
            id: true,
            leetcodeNumber: true,
            title: true,
            difficulty: true,
            status: true,
            needsReview: true,
          },
        })
      : [];

  return {
    ...problem,
    topics: problem.topics.map((t) => t.topic),
    companies: mapCompanyTags(problem.companies),
    relatedProblems: related,
  };
}

export async function createProblem(input: CreateProblemInput) {
  const url = input.leetcodeUrl?.trim() || null;
  const baseSlug = extractSlugFromUrl(url) ?? slugify(input.title);
  let slug = baseSlug;

  const existing = await prisma.problem.findUnique({ where: { slug } });
  if (existing) {
    slug = `${baseSlug}-${Date.now().toString(36)}`;
  }

  return prisma.$transaction(async (tx) => {
    const problem = await tx.problem.create({
      data: {
        slug,
        title: input.title,
        leetcodeNumber: input.leetcodeNumber ?? null,
        leetcodeUrl: url,
        difficulty: input.difficulty,
        status: input.status,
        needsReview: input.needsReview,
        confidence: input.confidence ?? null,
        nextReviewAt: input.nextReviewAt ? new Date(input.nextReviewAt) : null,
      },
    });

    for (const rawTopic of input.topics ?? []) {
      const name = normalizeTopicName(rawTopic);
      const tSlug = slugify(name);
      if (!tSlug) continue;
      const topic = await tx.topic.upsert({
        where: { slug: tSlug },
        update: {},
        create: { name, slug: tSlug },
      });
      await tx.problemTopic.upsert({
        where: { problemId_topicId: { problemId: problem.id, topicId: topic.id } },
        update: {},
        create: { problemId: problem.id, topicId: topic.id },
      });
    }

    return problem.id;
  }).then(async (problemId) => {
    await tagProblemWithUnknownIfNeeded(problemId);
    const created = await prisma.problem.findUnique({
      where: { id: problemId },
      include: { topics: { include: { topic: true } }, companies: { include: { company: true } } },
    });
    return created
      ? {
          ...created,
          topics: created.topics.map((t) => t.topic),
          companies: mapCompanyTags(created.companies),
        }
      : created;
  });
}

export async function updateProblem(id: number, input: UpdateProblemInput) {
  const existing = await prisma.problem.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${id} not found`);
  }

  return prisma.$transaction(async (tx) => {
    const data: Prisma.ProblemUpdateInput = {};
    if (input.title !== undefined) {
      data.title = input.title;
      if (existing.needsMetadata && !input.title.startsWith('Untitled Problem')) {
        data.needsMetadata = false;
      }
    }
    if (input.leetcodeNumber !== undefined) data.leetcodeNumber = input.leetcodeNumber;
    if (input.leetcodeUrl !== undefined) data.leetcodeUrl = input.leetcodeUrl || null;
    if (input.difficulty !== undefined) data.difficulty = input.difficulty;
    if (input.status !== undefined) {
      data.status = input.status;
      if (input.status === 'SOLVED' && !existing.lastSolvedAt) {
        data.lastSolvedAt = new Date();
      }
    }
    if (input.needsReview !== undefined) data.needsReview = input.needsReview;
    if (input.confidence !== undefined) data.confidence = input.confidence;
    if (input.nextReviewAt !== undefined) {
      data.nextReviewAt = input.nextReviewAt ? new Date(input.nextReviewAt) : null;
    }

    await tx.problem.update({ where: { id }, data });

    if (input.topics !== undefined) {
      await tx.problemTopic.deleteMany({ where: { problemId: id } });
      for (const rawTopic of input.topics) {
        const name = normalizeTopicName(rawTopic);
        const tSlug = slugify(name);
        if (!tSlug) continue;
        const topic = await tx.topic.upsert({
          where: { slug: tSlug },
          update: {},
          create: { name, slug: tSlug },
        });
        await tx.problemTopic.upsert({
          where: { problemId_topicId: { problemId: id, topicId: topic.id } },
          update: {},
          create: { problemId: id, topicId: topic.id },
        });
      }
    }

    return tx.problem.findUnique({
      where: { id },
      include: { topics: { include: { topic: true } }, companies: { include: { company: true } } },
    });
  }).then((updated) =>
    updated
      ? {
          ...updated,
          topics: updated.topics.map((t) => t.topic),
          companies: mapCompanyTags(updated.companies),
        }
      : updated
  );
}

export async function bulkUpdateProblems(input: {
  ids: number[];
  status?: string;
  difficulty?: string;
  needsReview?: boolean;
  confidence?: number | null;
  addTopics?: string[];
}) {
  return prisma.$transaction(async (tx) => {
    const data: Prisma.ProblemUpdateManyMutationInput = {};
    if (input.status !== undefined) data.status = input.status;
    if (input.difficulty !== undefined) data.difficulty = input.difficulty;
    if (input.needsReview !== undefined) data.needsReview = input.needsReview;
    if (input.confidence !== undefined) data.confidence = input.confidence;

    let updated = 0;
    if (Object.keys(data).length > 0) {
      const res = await tx.problem.updateMany({
        where: { id: { in: input.ids } },
        data,
      });
      updated = res.count;
    }

    if (input.addTopics && input.addTopics.length > 0) {
      for (const rawTopic of input.addTopics) {
        const name = normalizeTopicName(rawTopic);
        const tSlug = slugify(name);
        if (!tSlug) continue;
        const topic = await tx.topic.upsert({
          where: { slug: tSlug },
          update: {},
          create: { name, slug: tSlug },
        });
        for (const pid of input.ids) {
          await tx.problemTopic.upsert({
            where: { problemId_topicId: { problemId: pid, topicId: topic.id } },
            update: {},
            create: { problemId: pid, topicId: topic.id },
          });
        }
      }
      updated = Math.max(updated, input.ids.length);
    }

    return { updatedCount: updated };
  });
}

export async function deleteProblem(id: number) {
  const existing = await prisma.problem.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'PROBLEM_NOT_FOUND', `Problem #${id} not found`);
  }
  await prisma.problem.delete({ where: { id } });
  return { deleted: true, id };
}

export async function listTopics() {
  const topics = await prisma.topic.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { problems: true } } },
  });
  return topics.map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    category: t.category,
    problemCount: t._count.problems,
  }));
}

const NEETCODE_TOPIC_ORDER = [
  'arrays-hashing',
  'arrays',
  'hashing',
  'two-pointers',
  'sliding-window',
  'stack',
  'binary-search',
  'linked-list',
  'trees',
  'binary-tree',
  'tries',
  'heap-priority-queue',
  'backtracking',
  'graphs',
  'advanced-graphs',
  '1-d-dynamic-programming',
  '2-d-dynamic-programming',
  'dynamic-programming',
  'greedy',
  'intervals',
  'math-geometry',
  'math',
  'bit-manipulation',
  'prefix-sum',
  'sorting',
  'string',
  'brute-force',
];

export async function listProblemsByTopic() {
  const topics = await prisma.topic.findMany({
    include: {
      problems: {
        include: {
          problem: {
            include: {
              attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }], take: 1 },
              comments: { orderBy: { createdAt: 'desc' }, take: 1 },
            },
          },
        },
      },
    },
  });

  const diffRank: Record<string, number> = { EASY: 1, MEDIUM: 2, HARD: 3 };

  return topics
    .filter((t) => t.problems.length > 0)
    .map((t) => {
      const problems = t.problems
        .map((pt) => {
          const p = pt.problem;
          return {
            id: p.id,
            title: p.title,
            leetcodeUrl: p.leetcodeUrl,
            difficulty: p.difficulty,
            status: p.status,
            needsReview: p.needsReview,
            lastSolvedAt: p.lastSolvedAt,
            latestAttempt: p.attempts[0] ?? null,
            latestComment: p.comments[0] ?? null,
          };
        })
        .sort((a, b) => (diffRank[a.difficulty] ?? 2) - (diffRank[b.difficulty] ?? 2) || a.id - b.id);

      const completedCount = problems.filter((p) => p.status === 'SOLVED').length;
      const revisitCount = problems.filter((p) => p.status === 'NEEDS_REVIEW' || p.needsReview).length;
      const unsolvedCount = problems.length - completedCount - revisitCount;

      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        totalCount: problems.length,
        completedCount,
        revisitCount,
        unsolvedCount,
        problems,
      };
    })
    .sort((a, b) => {
      const ia = NEETCODE_TOPIC_ORDER.indexOf(a.slug);
      const ib = NEETCODE_TOPIC_ORDER.indexOf(b.slug);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b.totalCount - a.totalCount;
    });
}
