'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/routing';
import { SPRING_SMOOTH } from '@/lib/motion';
import { cn } from '@/lib/utils';
import {
  Background,
  Controls,
  type Edge,
  Handle,
  MarkerType,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
} from '@xyflow/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import { AlertTriangle, ArrowRight, ShieldAlert, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import type { AssetDependency, AssetItem } from '../api/assets-api';

const NODE_WIDTH = 220;
const NODE_HEIGHT = 86;

interface AssetNodeData extends Record<string, unknown> {
  asset: AssetItem;
  isDimmed: boolean;
  isSelected: boolean;
  isImpacted: boolean;
}

function AssetGraphNode({ data }: NodeProps<Node<AssetNodeData>>) {
  const { asset, isDimmed, isSelected, isImpacted } = data;
  const isFrozen = asset.status === 'FROZEN_FOR_REFACTOR';

  return (
    <div
      className={cn(
        'w-[220px] rounded-[10px] border bg-surface px-3 py-2.5 shadow-sm transition-opacity duration-200',
        isDimmed ? 'opacity-20' : 'opacity-100',
        isSelected
          ? 'border-accent-primary ring-2 ring-accent-primary/30'
          : isFrozen
            ? 'border-status-danger'
            : isImpacted
              ? 'border-status-warning'
              : 'border-border-subtle',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border-0 !bg-text-secondary"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'h-2 w-2 shrink-0 rounded-full',
              isFrozen ? 'bg-status-danger' : 'bg-status-active',
            )}
          />
          <span className="font-mono text-xs font-semibold text-text-primary">
            {asset.code}
          </span>
        </div>
        <Badge
          variant={
            asset.criticality === 'CRITICAL'
              ? 'danger'
              : asset.criticality === 'HIGH'
                ? 'warning'
                : 'secondary'
          }
          className="px-1.5 py-0 text-[10px]"
        >
          {asset.criticality}
        </Badge>
      </div>
      <p className="mt-1 truncate text-xs text-text-secondary">{asset.name}</p>
      <div className="mt-2 flex items-center justify-between font-mono text-[11px] tabular-nums text-text-secondary">
        <span>
          {asset.currentDebtHours}/{asset.debtCeilingHours}h
        </span>
        <span className="flex items-center gap-1">
          {asset.isSpof ? (
            <ShieldAlert className="h-3.5 w-3.5 text-status-danger" />
          ) : null}
          {asset.debtRatioPercent}%
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border-0 !bg-text-secondary"
      />
    </div>
  );
}

const nodeTypes = {
  assetNode: AssetGraphNode,
};

function computeBlastRadius(
  selectedId: string,
  edges: ReadonlyArray<AssetDependency>,
) {
  // Edge semantics: sourceAssetId depends on targetAssetId.
  // If selectedId fails, upstream dependents (nodes where target -> ... -> source) are affected.
  const reverseAdj = new Map<string, string[]>();
  const directDeps = new Set<string>();

  for (const edge of edges) {
    const rev = reverseAdj.get(edge.targetAssetId);
    if (rev) {
      rev.push(edge.sourceAssetId);
    } else {
      reverseAdj.set(edge.targetAssetId, [edge.sourceAssetId]);
    }
    if (edge.sourceAssetId === selectedId) {
      directDeps.add(edge.targetAssetId);
    }
  }

  const upstreamDependents = new Set<string>();
  const queue: string[] = [...(reverseAdj.get(selectedId) ?? [])];
  while (queue.length > 0) {
    const curr = queue.shift();
    if (!curr || curr === selectedId || upstreamDependents.has(curr)) {
      continue;
    }
    upstreamDependents.add(curr);
    for (const parent of reverseAdj.get(curr) ?? []) {
      if (!upstreamDependents.has(parent)) {
        queue.push(parent);
      }
    }
  }

  const highlightedNodes = new Set<string>([
    selectedId,
    ...upstreamDependents,
    ...directDeps,
  ]);

  return {
    upstreamDependents,
    directDeps,
    highlightedNodes,
  };
}

export function BlastRadiusGraph({
  assets,
  dependencies,
  isLoading,
}: {
  assets: AssetItem[];
  dependencies: AssetDependency[];
  isLoading: boolean;
}) {
  const t = useTranslations('assets');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const blastRadius = useMemo(() => {
    if (!selectedNodeId) return null;
    return computeBlastRadius(selectedNodeId, dependencies);
  }, [selectedNodeId, dependencies]);

  const { nodes, edges } = useMemo(() => {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'LR', nodesep: 48, ranksep: 96 });

    for (const asset of assets) {
      g.setNode(asset.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
    }
    for (const dep of dependencies) {
      g.setEdge(dep.sourceAssetId, dep.targetAssetId);
    }

    dagre.layout(g);

    const laidOutNodes: Node<AssetNodeData>[] = assets.map((asset) => {
      const pos = g.node(asset.id) ?? { x: 0, y: 0 };
      const isSelected = selectedNodeId === asset.id;
      const isHighlighted = blastRadius
        ? blastRadius.highlightedNodes.has(asset.id)
        : true;

      return {
        id: asset.id,
        type: 'assetNode',
        position: {
          x: pos.x - NODE_WIDTH / 2,
          y: pos.y - NODE_HEIGHT / 2,
        },
        data: {
          asset,
          isSelected,
          isDimmed: Boolean(selectedNodeId) && !isHighlighted,
          isImpacted: Boolean(
            blastRadius?.upstreamDependents.has(asset.id) && !isSelected,
          ),
        },
      };
    });

    const laidOutEdges: Edge[] = dependencies.map((dep) => {
      const isEdgeHighlighted = blastRadius
        ? blastRadius.highlightedNodes.has(dep.sourceAssetId) &&
          blastRadius.highlightedNodes.has(dep.targetAssetId)
        : true;
      const isHard = dep.dependencyType === 'HARD';

      return {
        id: dep.id,
        source: dep.sourceAssetId,
        target: dep.targetAssetId,
        animated:
          (Boolean(selectedNodeId) && isEdgeHighlighted) ||
          (isHard && isEdgeHighlighted),
        label: dep.dependencyType,
        style: {
          stroke: isHard ? '#EF4444' : '#3B82F6',
          strokeWidth: isEdgeHighlighted ? 2 : 1,
          strokeDasharray: isHard ? undefined : '5,5',
          opacity: selectedNodeId && !isEdgeHighlighted ? 0.2 : 0.9,
        },
        labelStyle: {
          fill: '#A1A1AA',
          fontSize: 10,
          fontFamily: 'var(--font-mono)',
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isHard ? '#EF4444' : '#3B82F6',
        },
      };
    });

    return { nodes: laidOutNodes, edges: laidOutEdges };
  }, [assets, dependencies, selectedNodeId, blastRadius]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedNodeId) ?? null,
    [assets, selectedNodeId],
  );

  if (isLoading) {
    return (
      <div className="bg-dot-grid relative h-[calc(100dvh-220px)] w-full overflow-hidden rounded-[10px] border border-border-subtle bg-surface p-6">
        <div className="grid h-full grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-3 self-center">
            <Skeleton className="h-20 w-52 rounded-[10px]" />
            <Skeleton className="h-20 w-52 rounded-[10px]" />
          </div>
          <div className="space-y-3 self-center">
            <Skeleton className="h-20 w-52 rounded-[10px]" />
          </div>
          <div className="space-y-3 self-end justify-self-end">
            <Skeleton className="h-28 w-72 rounded-[10px]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-dot-grid relative h-[calc(100dvh-220px)] w-full overflow-hidden rounded-[10px] border border-border-subtle bg-surface">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) =>
          setSelectedNodeId((prev) => (prev === node.id ? null : node.id))
        }
        onPaneClick={() => setSelectedNodeId(null)}
        fitView
        minZoom={0.3}
        maxZoom={1.5}
      >
        <Background gap={20} size={1} color="rgba(255,255,255,0.06)" />
        <Controls className="!border-border-subtle !bg-elevated !text-text-primary" />
      </ReactFlow>

      {/* Bottom-Right Mini Inspector Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={selectedAsset ? selectedAsset.id : 'inspector-idle'}
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 20, opacity: 0 }}
          transition={SPRING_SMOOTH}
          className="pointer-events-auto absolute bottom-4 right-4 z-10 w-72 rounded-[10px] border border-border-subtle bg-elevated/95 p-3.5 shadow-lg backdrop-blur"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              {t('graph.inspectorTitle')}
            </span>
            {selectedAsset ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-xs"
                onClick={() => setSelectedNodeId(null)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>

          {selectedAsset && blastRadius ? (
            <div className="mt-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">
                  {t('graph.selectedNode')}
                </span>
                <span className="font-mono font-semibold text-text-primary">
                  {selectedAsset.code}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">
                  {t('graph.affectedServices')}
                </span>
                <span className="font-mono text-sm font-bold text-status-warning tabular-nums">
                  {blastRadius.upstreamDependents.size}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">
                  {t('graph.directDependencies')}
                </span>
                <span className="font-mono font-semibold text-text-primary tabular-nums">
                  {blastRadius.directDeps.size}
                </span>
              </div>
              {selectedAsset.status === 'FROZEN_FOR_REFACTOR' ? (
                <div className="mt-2 flex items-center gap-1.5 rounded-md bg-status-danger/15 px-2 py-1 text-status-danger">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{t('graph.frozenWarning')}</span>
                </div>
              ) : null}
              <Link
                href={`/assets/${selectedAsset.id}`}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs font-medium text-accent-primary hover:bg-accent-primary/10"
              >
                <span>{t('graph.view360')}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Link>
            </div>
          ) : (
            <p className="mt-2 text-xs text-text-secondary">
              {t('graph.clickHint')}
            </p>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
