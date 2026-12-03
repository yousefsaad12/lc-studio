import * as React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Check, Plus, RefreshCw, Search, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Input, Modal, SelectInput, Textarea } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

const NODE_TYPE_COLORS: Record<string, { border: string; badge: string; bg: string }> = {
  PROBLEM: { border: '#292A30', badge: '#A1A1AA', bg: '#101114' },
  PATTERN: { border: '#5278E8', badge: '#7A9AF2', bg: '#111626' },
  DATA_STRUCTURE: { border: '#3B6E5C', badge: '#6EE7B7', bg: '#0E1714' },
  CONCEPT: { border: '#4A4E5A', badge: '#D4D4D8', bg: '#15161A' },
  MISTAKE: { border: '#8C4343', badge: '#FCA5A5', bg: '#1B1112' },
  MISCONCEPTION: { border: '#8C5E2A', badge: '#FCD34D', bg: '#1B160F' },
  KNOWLEDGE_GAP: { border: '#8C5E2A', badge: '#FBBF24', bg: '#1B160F' },
  LEARNING_INSIGHT: { border: '#5278E8', badge: '#93C5FD', bg: '#121623' },
};

function layoutGraph(rawNodes: any[], rawEdges: any[], selectedNodeId: number | null) {
  // Clean 3-column comment-driven layout:
  // Left: Mistakes & Knowledge Gaps | Center: Commented Problems | Right: Patterns, Concepts & Insights
  const leftMistakes: any[] = [];
  const centerProblems: any[] = [];
  const rightConcepts: any[] = [];

  for (const n of rawNodes) {
    if (n.type === 'MISTAKE' || n.type === 'MISCONCEPTION' || n.type === 'KNOWLEDGE_GAP') {
      leftMistakes.push(n);
    } else if (n.type === 'PROBLEM') {
      centerProblems.push(n);
    } else {
      rightConcepts.push(n);
    }
  }

  const connectedSet = new Set<number>();
  if (selectedNodeId !== null) {
    connectedSet.add(selectedNodeId);
    for (const e of rawEdges) {
      if (e.sourceId === selectedNodeId) connectedSet.add(e.targetId);
      if (e.targetId === selectedNodeId) connectedSet.add(e.sourceId);
    }
  }

  const flowNodes: Node[] = [];

  const placeColumn = (list: any[], startX: number, colWidth: number, maxRows: number) => {
    list.forEach((n, idx) => {
      const col = Math.floor(idx / maxRows);
      const row = idx % maxRows;
      const styleCfg = NODE_TYPE_COLORS[n.type] ?? NODE_TYPE_COLORS.CONCEPT;
      const isSelected = selectedNodeId === n.id;
      const dimmed = selectedNodeId !== null && !connectedSet.has(n.id);

      flowNodes.push({
        id: String(n.id),
        position: { x: startX + col * colWidth, y: row * 82 },
        data: {
          label: (
            <div className="px-2.5 py-1.5 text-left">
              <div
                className="font-mono text-[9px] uppercase tracking-wider"
                style={{ color: styleCfg.badge }}
              >
                {n.type.replace('_', ' ')}
                {n.origin === 'AI_SUGGESTED' ? ' · AI' : ''}
              </div>
              <div className="max-w-[195px] truncate text-[12px] font-medium text-[#F4F4F5]">
                {n.label}
              </div>
            </div>
          ),
        },
        style: {
          background: styleCfg.bg,
          border: `1px solid ${isSelected ? '#5278E8' : styleCfg.border}`,
          borderRadius: 10,
          padding: 0,
          width: 215,
          opacity: dimmed ? 0.2 : 1,
          boxShadow: isSelected ? '0 0 0 1px #5278E8' : 'none',
        },
      });
    });
  };

  placeColumn(leftMistakes, 0, 240, 10);
  placeColumn(centerProblems, 310, 245, 11);
  const problemCols = Math.max(1, Math.ceil(centerProblems.length / 11));
  placeColumn(rightConcepts, 310 + problemCols * 245 + 70, 240, 10);

  const flowEdges: Edge[] = rawEdges.map((e) => {
    const isHighlighted =
      selectedNodeId !== null && (e.sourceId === selectedNodeId || e.targetId === selectedNodeId);
    const dimmed = selectedNodeId !== null && !isHighlighted;
    return {
      id: String(e.id),
      source: String(e.sourceId),
      target: String(e.targetId),
      animated: e.reviewState === 'PENDING',
      style: {
        stroke: isHighlighted
          ? '#5278E8'
          : e.relationType === 'EXPOSES_MISTAKE'
            ? '#8C4343'
            : e.origin === 'AI_SUGGESTED'
              ? '#D97706'
              : '#2E3038',
        strokeWidth: isHighlighted ? 1.8 : 1,
        strokeDasharray: e.origin === 'AI_SUGGESTED' ? '4 3' : undefined,
        opacity: dimmed ? 0.12 : 0.85,
      },
    };
  });

  return { flowNodes, flowEdges };
}

export function KnowledgeGraphPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState('');
  const [topic, setTopic] = React.useState('');
  const [difficulty, setDifficulty] = React.useState('');
  const [includePending, setIncludePending] = React.useState(true);
  const [selectedNodeId, setSelectedNodeId] = React.useState<number | null>(null);
  const [addNodeOpen, setAddNodeOpen] = React.useState(false);
  const [newNode, setNewNode] = React.useState({ type: 'CONCEPT', label: '', description: '' });

  const { data: topics } = useQuery({
    queryKey: ['topics'],
    queryFn: api.listTopics,
  });

  const { data: graphData, isLoading } = useQuery({
    queryKey: ['graph', { search, topic, difficulty, includePending }],
    queryFn: () =>
      api.getGraph({
        search: search.trim() || undefined,
        topic: topic || undefined,
        difficulty: difficulty || undefined,
        includePending,
      }),
  });

  const { data: inspector } = useQuery({
    queryKey: ['graph-node', selectedNodeId],
    queryFn: () => api.getGraphNode(selectedNodeId!),
    enabled: selectedNodeId !== null,
  });

  const syncMutation = useMutation({
    mutationFn: api.syncGraph,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['graph'] }),
  });

  const createNodeMutation = useMutation({
    mutationFn: api.createGraphNode,
    onSuccess: () => {
      setAddNodeOpen(false);
      setNewNode({ type: 'CONCEPT', label: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['graph'] });
    },
  });

  const reviewEdgeMutation = useMutation({
    mutationFn: ({ edgeId, reviewState }: { edgeId: number; reviewState: 'APPROVED' | 'REJECTED' }) =>
      api.reviewGraphEdge(edgeId, reviewState),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['graph'] });
      queryClient.invalidateQueries({ queryKey: ['graph-node', selectedNodeId] });
    },
  });

  const { flowNodes, flowEdges } = React.useMemo(() => {
    if (!graphData) return { flowNodes: [], flowEdges: [] };
    return layoutGraph(graphData.nodes, graphData.edges, selectedNodeId);
  }, [graphData, selectedNodeId]);

  return (
    <div className="flex h-[calc(100vh-112px)] min-h-[620px] flex-col">
      {/* Graph Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#292A30] bg-[#101114] px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search nodes..."
              className="pl-7"
            />
          </div>
          <SelectInput value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="">All Topics</option>
            {(topics ?? []).map((t) => (
              <option key={t.id} value={t.slug}>
                {t.name}
              </option>
            ))}
          </SelectInput>
          <SelectInput value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value="">All Levels</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </SelectInput>
          <label className="flex items-center gap-1.5 font-mono text-[11px] text-[#A1A1AA]">
            <input
              type="checkbox"
              checked={includePending}
              onChange={(e) => setIncludePending(e.target.checked)}
              className="accent-[#5278E8]"
            />
            Show AI Suggested
          </label>
          {selectedNodeId !== null && (
            <Button size="xs" variant="ghost" onClick={() => setSelectedNodeId(null)}>
              Clear Selection
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-[#A1A1AA]">
            Built from your comments · {graphData?.nodes.length ?? 0} nodes · {graphData?.edges.length ?? 0} edges
          </span>
          <Button size="sm" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending}>
            <RefreshCw className={cn('h-3.5 w-3.5', syncMutation.isPending && 'animate-spin')} />
            Rebuild from Comments
          </Button>
          <Button size="sm" variant="primary" onClick={() => setAddNodeOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Node
          </Button>
        </div>
      </div>

      {/* Main Split: Canvas + Inspector Drawer */}
      <div className="relative flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          {isLoading ? (
            <div className="p-6 font-mono text-[12px] text-[#71717A]">Loading knowledge graph...</div>
          ) : (
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              fitView
              onNodeClick={(_, node) => setSelectedNodeId(Number.parseInt(node.id, 10))}
              onPaneClick={() => setSelectedNodeId(null)}
              minZoom={0.2}
              maxZoom={1.8}
            >
              <Background color="#1B1C20" gap={20} size={1} />
              <Controls showInteractive={false} />
              <MiniMap
                nodeColor="#292A30"
                maskColor="rgba(8, 9, 11, 0.75)"
              />
            </ReactFlow>
          )}
        </div>

        {/* Right Node Inspector */}
        {selectedNodeId !== null && inspector && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-[#292A30] bg-[#101114] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#292A30] px-4 py-2.5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#7A9AF2]">
                  {inspector.node.type} · {inspector.node.origin}
                </div>
                <div className="mt-0.5 text-[13px] font-semibold text-[#F4F4F5]">
                  {inspector.node.label}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                className="rounded p-1 text-[#71717A] hover:bg-[#1B1C20] hover:text-[#F4F4F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4">
              {inspector.node.description && (
                <p className="text-[12px] leading-relaxed text-[#A1A1AA]">
                  {inspector.node.description}
                </p>
              )}

              {inspector.node.problem && (
                <div className="border border-[#292A30] bg-[#08090B] p-2.5">
                  <div className="font-mono text-[10px] text-[#71717A]">LINKED PROBLEM</div>
                  <Link
                    to={`/problems/${inspector.node.problem.id}`}
                    className="mt-1 block text-[12px] font-medium text-[#7A9AF2] hover:underline"
                  >
                    Open {inspector.node.problem.title} →
                  </Link>
                </div>
              )}

              {/* Connected Relationships */}
              <div>
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                  Relationships ({inspector.node.outgoingEdges.length + inspector.node.incomingEdges.length})
                </div>
                <div className="space-y-1.5">
                  {[...inspector.node.outgoingEdges, ...inspector.node.incomingEdges].map((e: any) => {
                    const other = e.target ?? e.source;
                    return (
                      <div
                        key={e.id}
                        className="rounded-[3px] border border-[#292A30] bg-[#08090B] p-2"
                      >
                        <div className="flex items-center justify-between font-mono text-[10px]">
                          <span className="text-[#7A9AF2]">{e.relationType}</span>
                          <span className="text-[#71717A]">{e.origin}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedNodeId(other.id)}
                          className="mt-0.5 text-left text-[12px] font-medium text-[#F4F4F5] hover:text-[#7A9AF2]"
                        >
                          {other.label}
                        </button>
                        {e.evidenceSummary && (
                          <div className="mt-0.5 text-[11px] text-[#71717A]">{e.evidenceSummary}</div>
                        )}
                        {e.reviewState === 'PENDING' && (
                          <div className="mt-1.5 flex gap-1.5">
                            <Button
                              size="xs"
                              variant="primary"
                              onClick={() =>
                                reviewEdgeMutation.mutate({ edgeId: e.id, reviewState: 'APPROVED' })
                              }
                            >
                              <Check className="h-3 w-3" /> Confirm
                            </Button>
                            <Button
                              size="xs"
                              variant="danger"
                              onClick={() =>
                                reviewEdgeMutation.mutate({ edgeId: e.id, reviewState: 'REJECTED' })
                              }
                            >
                              <X className="h-3 w-3" /> Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Supporting Comments */}
              {inspector.supportingComments?.length > 0 && (
                <div>
                  <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                    Supporting Comments ({inspector.supportingComments.length})
                  </div>
                  <div className="space-y-1.5">
                    {inspector.supportingComments.map((c: any) => (
                      <Link
                        key={c.id}
                        to={`/problems/${c.problem.id}`}
                        className="block rounded-[3px] border border-[#292A30] bg-[#08090B] p-2 hover:border-[#5278E8]"
                      >
                        <div className="font-mono text-[10px] text-[#7A9AF2]">{c.problem.title}</div>
                        <p className="mt-0.5 text-[11px] text-[#D4D4D8]">“{c.content}”</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Add Node Modal */}
      <Modal
        open={addNodeOpen}
        onOpenChange={setAddNodeOpen}
        title="Add Knowledge Node"
        description="Create a confirmed concept, pattern, mistake, or insight node."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createNodeMutation.mutate({
              type: newNode.type,
              label: newNode.label,
              description: newNode.description || null,
              origin: 'USER_CONFIRMED',
            });
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">Node Type</label>
            <SelectInput
              className="w-full"
              value={newNode.type}
              onChange={(e) => setNewNode((n) => ({ ...n, type: e.target.value }))}
            >
              <option value="CONCEPT">Concept</option>
              <option value="PATTERN">Pattern</option>
              <option value="DATA_STRUCTURE">Data Structure</option>
              <option value="MISTAKE">Mistake</option>
              <option value="MISCONCEPTION">Misconception</option>
              <option value="KNOWLEDGE_GAP">Knowledge Gap</option>
              <option value="LEARNING_INSIGHT">Learning Insight</option>
            </SelectInput>
          </div>
          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">Label *</label>
            <Input
              required
              placeholder="Monotonic Stack Invariant"
              value={newNode.label}
              onChange={(e) => setNewNode((n) => ({ ...n, label: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-[#A1A1AA]">Description</label>
            <Textarea
              rows={3}
              value={newNode.description}
              onChange={(e) => setNewNode((n) => ({ ...n, description: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setAddNodeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={createNodeMutation.isPending}>
              Create Node
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
