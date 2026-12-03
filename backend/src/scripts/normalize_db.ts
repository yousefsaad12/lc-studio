import { prisma } from '../db/index.js';
import { normalizeTopicName, slugify } from '../lib/slug.js';
import { syncDeterministicGraph } from '../modules/graph/graph.service.js';

async function main() {
  // 1. Consolidate shorthand topics into canonical NeetCode topics
  const allTopics = await prisma.topic.findMany({ include: { problems: true } });
  let mergedCount = 0;

  for (const t of allTopics) {
    const canonicalName = normalizeTopicName(t.name);
    const canonicalSlug = slugify(canonicalName);
    if (t.slug === canonicalSlug && t.name === canonicalName) continue;

    const target = await prisma.topic.upsert({
      where: { slug: canonicalSlug },
      update: { name: canonicalName },
      create: { name: canonicalName, slug: canonicalSlug, category: 'TOPIC' },
    });

    for (const pt of t.problems) {
      await prisma.problemTopic.upsert({
        where: { problemId_topicId: { problemId: pt.problemId, topicId: target.id } },
        update: {},
        create: { problemId: pt.problemId, topicId: target.id },
      });
    }

    await prisma.topic.delete({ where: { id: t.id } });
    mergedCount++;
  }

  // 2. Make all completed/solved problems uncompleted (NOT_STARTED), while keeping all Revisit ones intact
  const resetRes = await prisma.problem.updateMany({
    where: {
      needsReview: false,
      status: { not: 'NEEDS_REVIEW' },
    },
    data: {
      status: 'NOT_STARTED',
      needsReview: false,
    },
  });

  // Ensure revisit ones stay explicitly NEEDS_REVIEW + needsReview: true
  const revisitRes = await prisma.problem.updateMany({
    where: {
      OR: [{ needsReview: true }, { status: 'NEEDS_REVIEW' }],
    },
    data: {
      status: 'NEEDS_REVIEW',
      needsReview: true,
    },
  });

  // 3. Re-sync deterministic knowledge graph (clean up removed topic nodes)
  await prisma.knowledgeNode.deleteMany({ where: { type: { in: ['PATTERN', 'DATA_STRUCTURE', 'CONCEPT'] }, origin: 'DETERMINISTIC' } });
  const graphRes = await syncDeterministicGraph();

  console.log('[Normalize] Merged duplicate topics:', mergedCount);
  console.log('[Normalize] Set to Unsolved (NOT_STARTED):', resetRes.count);
  console.log('[Normalize] Kept as Revisit (NEEDS_REVIEW):', revisitRes.count);
  console.log('[Normalize] Remaining canonical topics:', await prisma.topic.count());
  console.log('[Normalize] Graph synced:', graphRes);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[Normalize] Failed:', err);
    process.exit(1);
  });
