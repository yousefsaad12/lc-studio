import { prisma } from '../../db/index.js';
import { GRAPH_SIGNAL_RULES } from '../../config/patterns.js';
import { AppError } from '../../lib/errors.js';
import { slugify } from '../../lib/slug.js';

let syncInFlight: Promise<{ commentedProblems: number; nodesUpserted: number; edgesUpserted: number }> | null = null;
let graphDirty = false;

export function markGraphDirty() {
  graphDirty = true;
}

export function syncDeterministicGraph() {
  if (syncInFlight) return syncInFlight;
  graphDirty = false;
  syncInFlight = runSyncDeterministicGraph().finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

async function runSyncDeterministicGraph() {
  // Strictly comment-driven: only problems that have at least 1 user comment
  const commentedProblems = await prisma.problem.findMany({
    where: { comments: { some: {} } },
    include: {
      topics: { include: { topic: true } },
      attempts: { orderBy: [{ attemptedAt: 'desc' }, { createdAt: 'desc' }], take: 1 },
      comments: { orderBy: { createdAt: 'desc' } },
    },
  });

  // Remove stale deterministic nodes/edges so untouched problems never clutter the graph
  await prisma.knowledgeEdge.deleteMany({ where: { origin: 'DETERMINISTIC' } });
  await prisma.knowledgeNode.deleteMany({ where: { origin: 'DETERMINISTIC' } });

  let nodesUpserted = 0;
  let edgesUpserted = 0;

  const problemNodeIdByProblemId = new Map<number, number>();

  for (const p of commentedProblems) {
    const key = `problem:${p.id}`;
    const meta = JSON.stringify({
      problemId: p.id,
      difficulty: p.difficulty,
      status: p.status,
      needsReview: p.needsReview,
      commentCount: p.comments.length,
      latestComment: p.comments[0]?.content.slice(0, 140) ?? '',
    });

    const node = await prisma.knowledgeNode.upsert({
      where: { key },
      update: { label: p.title, description: p.comments[0]?.content ?? null, metadataJson: meta, problemId: p.id },
      create: {
        key,
        type: 'PROBLEM',
        label: p.title,
        description: p.comments[0]?.content ?? null,
        problemId: p.id,
        origin: 'DETERMINISTIC',
        reviewState: 'APPROVED',
        metadataJson: meta,
      },
    });
    problemNodeIdByProblemId.set(p.id, node.id);
    nodesUpserted++;
  }

  // Extract signal nodes (Mistakes, Patterns, Concepts, Insights) strictly from comment text
  const signalNodeIdByKey = new Map<string, number>();

  for (const rule of GRAPH_SIGNAL_RULES) {
    const matchesByProblem = new Map<number, Array<{ id: number; content: string }>>();

    for (const p of commentedProblems) {
      for (const c of p.comments) {
        if (rule.regex.test(c.content)) {
          const list = matchesByProblem.get(p.id) ?? [];
          list.push({ id: c.id, content: c.content });
          matchesByProblem.set(p.id, list);
        }
      }
    }

    if (matchesByProblem.size === 0) continue;

    const signalNode = await prisma.knowledgeNode.upsert({
      where: { key: rule.key },
      update: { label: rule.label, description: rule.description, type: rule.type },
      create: {
        key: rule.key,
        type: rule.type,
        label: rule.label,
        description: rule.description,
        origin: 'DETERMINISTIC',
        reviewState: 'APPROVED',
      },
    });
    signalNodeIdByKey.set(rule.key, signalNode.id);
    nodesUpserted++;

    for (const [problemId, matchedComments] of matchesByProblem.entries()) {
      const pNodeId = problemNodeIdByProblemId.get(problemId);
      if (!pNodeId) continue;

      const commentIds = matchedComments.map((c) => c.id);
      const snippet = matchedComments[0].content.slice(0, 120);

      await prisma.knowledgeEdge.upsert({
        where: {
          sourceId_targetId_relationType: {
            sourceId: pNodeId,
            targetId: signalNode.id,
            relationType: rule.relationType,
          },
        },
        update: {
          evidenceSummary: `â€œ${snippet}${matchedComments[0].content.length > 120 ? 'â€¦' : ''}â€`,
          evidenceCommentIdsJson: JSON.stringify(commentIds),
        },
        create: {
          sourceId: pNodeId,
          targetId: signalNode.id,
          relationType: rule.relationType,
          origin: 'DETERMINISTIC',
          reviewState: 'APPROVED',
          confidence: 0.92,
          evidenceSummary: `â€œ${snippet}${matchedComments[0].content.length > 120 ? 'â€¦' : ''}â€`,
          evidenceCommentIdsJson: JSON.stringify(commentIds),
        },
      });
      edgesUpserted++;
    }
  }

  return {
    commentedProblems: commentedProblems.length,
    nodesUpserted,
    edgesUpserted,
  };
}

export interface GraphFilterQuery {
  nodeTypes?: string;
  topic?: string;
  difficulty?: string;
  origin?: string;
  includePending?: boolean;
  search?: string;
}

export async function getGraphData(query: GraphFilterQuery) {
  const count = await prisma.knowledgeNode.count();
  if (count === 0 || graphDirty) {
    await syncDeterministicGraph();
  }

  const allowedReviewStates = query.includePending ? ['APPROVED', 'PENDING'] : ['APPROVED'];

  const [allNodes, allEdges] = await Promise.all([
    prisma.knowledgeNode.findMany({
      where: { reviewState: { in: allowedReviewStates } },
      include: {
        problem: {
          select: {
            id: true,
            leetcodeNumber: true,
            title: true,
            difficulty: true,
            status: true,
            needsReview: true,
            topics: { include: { topic: { select: { slug: true, name: true } } } },
            _count: { select: { comments: true } },
          },
        },
        topic: { select: { id: true, name: true, slug: true } },
      },
    }),
    prisma.knowledgeEdge.findMany({
      where: { reviewState: { in: allowedReviewStates } },
    }),
  ]);

  let nodes = allNodes;

  if (query.nodeTypes) {
    const types = new Set(query.nodeTypes.split(',').filter(Boolean));
    if (types.size > 0) {
      nodes = nodes.filter((n) => types.has(n.type));
    }
  }

  if (query.origin) {
    const origins = new Set(query.origin.split(',').filter(Boolean));
    if (origins.size > 0) {
      nodes = nodes.filter((n) => origins.has(n.origin));
    }
  }

  if (query.difficulty) {
    const diffs = new Set(query.difficulty.split(',').filter(Boolean));
    if (diffs.size > 0) {
      nodes = nodes.filter((n) => n.type !== 'PROBLEM' || (n.problem && diffs.has(n.problem.difficulty)));
    }
  }

  if (query.topic) {
    const tSlug = slugify(query.topic);
    nodes = nodes.filter((n) => {
      if (n.type === 'PROBLEM') {
        return n.problem?.topics.some((pt) => pt.topic.slug === tSlug);
      }
      return true;
    });
  }

  if (query.search?.trim()) {
    const q = query.search.trim().toLowerCase();
    const matchedIds = new Set(
      nodes
        .filter(
          (n) =>
            n.label.toLowerCase().includes(q) ||
            (n.description && n.description.toLowerCase().includes(q))
        )
        .map((n) => n.id)
    );
    const neighborIds = new Set(matchedIds);
    for (const e of allEdges) {
      if (matchedIds.has(e.sourceId)) neighborIds.add(e.targetId);
      if (matchedIds.has(e.targetId)) neighborIds.add(e.sourceId);
    }
    nodes = nodes.filter((n) => neighborIds.has(n.id));
  }

  const nodeIdSet = new Set(nodes.map((n) => n.id));
  const edges = allEdges.filter((e) => nodeIdSet.has(e.sourceId) && nodeIdSet.has(e.targetId));

  if (query.topic || query.difficulty) {
    const connectedIds = new Set<number>();
    for (const e of edges) {
      connectedIds.add(e.sourceId);
      connectedIds.add(e.targetId);
    }
    nodes = nodes.filter((n) => n.type === 'PROBLEM' || connectedIds.has(n.id));
  }

  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      key: n.key,
      type: n.type,
      label: n.label,
      description: n.description,
      origin: n.origin,
      reviewState: n.reviewState,
      problemId: n.problemId,
      topicId: n.topicId,
      problem: n.problem,
      topic: n.topic,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      sourceId: e.sourceId,
      targetId: e.targetId,
      relationType: e.relationType,
      origin: e.origin,
      reviewState: e.reviewState,
      confidence: e.confidence,
      evidenceSummary: e.evidenceSummary,
      evidenceCommentIds: e.evidenceCommentIdsJson
        ? (JSON.parse(e.evidenceCommentIdsJson) as number[])
        : [],
    })),
  };
}

export async function getNodeInspector(nodeId: number) {
  const node = await prisma.knowledgeNode.findUnique({
    where: { id: nodeId },
    include: {
      problem: {
        include: {
          topics: { include: { topic: true } },
          attempts: { orderBy: { createdAt: 'desc' }, take: 5 },
          comments: { orderBy: { createdAt: 'desc' } },
        },
      },
      topic: true,
      outgoingEdges: { include: { target: true } },
      incomingEdges: { include: { source: true } },
    },
  });

  if (!node) throw new AppError(404, 'NODE_NOT_FOUND', `Knowledge node #${nodeId} not found`);

  const allEdges = [...node.outgoingEdges, ...node.incomingEdges];
  const commentIdSet = new Set<number>();
  for (const e of allEdges) {
    if (e.evidenceCommentIdsJson) {
      try {
        const ids = JSON.parse(e.evidenceCommentIdsJson) as number[];
        ids.forEach((id) => commentIdSet.add(id));
      } catch {
        // ignore malformed json
      }
    }
  }

  if (node.problem) {
    node.problem.comments.forEach((c) => commentIdSet.add(c.id));
  }

  const supportingComments =
    commentIdSet.size > 0
      ? await prisma.comment.findMany({
          where: { id: { in: Array.from(commentIdSet) } },
          orderBy: { createdAt: 'desc' },
          include: { problem: { select: { id: true, title: true, leetcodeNumber: true } } },
        })
      : [];

  return {
    node,
    supportingComments,
  };
}

export async function createGraphNode(input: {
  type: string;
  label: string;
  description?: string | null;
  origin: string;
}) {
  const key = `${input.type.toLowerCase()}:${slugify(input.label)}`;
  return prisma.knowledgeNode.upsert({
    where: { key },
    update: { label: input.label, description: input.description ?? undefined },
    create: {
      key,
      type: input.type,
      label: input.label,
      description: input.description ?? null,
      origin: input.origin,
      reviewState: input.origin === 'AI_SUGGESTED' ? 'PENDING' : 'APPROVED',
    },
  });
}

export async function createGraphEdge(input: {
  sourceId: number;
  targetId: number;
  relationType: string;
  origin: string;
  confidence?: number | null;
  evidenceSummary?: string | null;
  evidenceCommentIds?: number[];
}) {
  if (input.sourceId === input.targetId) {
    throw new AppError(400, 'SELF_EDGE', 'Source and target nodes must be different');
  }
  return prisma.knowledgeEdge.upsert({
    where: {
      sourceId_targetId_relationType: {
        sourceId: input.sourceId,
        targetId: input.targetId,
        relationType: input.relationType,
      },
    },
    update: {
      evidenceSummary: input.evidenceSummary ?? undefined,
      evidenceCommentIdsJson:
        input.evidenceCommentIds && input.evidenceCommentIds.length > 0
          ? JSON.stringify(input.evidenceCommentIds)
          : undefined,
    },
    create: {
      sourceId: input.sourceId,
      targetId: input.targetId,
      relationType: input.relationType,
      origin: input.origin,
      reviewState: input.origin === 'AI_SUGGESTED' ? 'PENDING' : 'APPROVED',
      confidence: input.confidence ?? null,
      evidenceSummary: input.evidenceSummary ?? null,
      evidenceCommentIdsJson:
        input.evidenceCommentIds && input.evidenceCommentIds.length > 0
          ? JSON.stringify(input.evidenceCommentIds)
          : null,
    },
  });
}

export async function reviewGraphEdge(edgeId: number, reviewState: 'APPROVED' | 'REJECTED') {
  const edge = await prisma.knowledgeEdge.findUnique({ where: { id: edgeId } });
  if (!edge) throw new AppError(404, 'EDGE_NOT_FOUND', `Edge #${edgeId} not found`);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.knowledgeEdge.update({
      where: { id: edgeId },
      data: {
        reviewState,
        origin: reviewState === 'APPROVED' ? 'USER_CONFIRMED' : edge.origin,
      },
    });
    if (reviewState === 'APPROVED') {
      await tx.knowledgeNode.updateMany({
        where: { id: { in: [edge.sourceId, edge.targetId] }, reviewState: 'PENDING' },
        data: { reviewState: 'APPROVED', origin: 'USER_CONFIRMED' },
      });
    }
    return updated;
  });
}
