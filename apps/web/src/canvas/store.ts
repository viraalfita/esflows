"use client";

import { create } from "zustand";
import {
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  addEdge,
} from "@xyflow/react";
import type { NodeKind, RunStatus } from "@esflows/types";
import { NODE_DEFS } from "@esflows/types";

// ─── Node data shape ──────────────────────────────────────────────────────────

export interface EsflowNodeData extends Record<string, unknown> {
  kind: NodeKind;
  label: string;
  // kind-specific config
  prompt?: string;
  model?: string;
  imageUrl?: string;
  fileName?: string; // for upload nodes
  // runtime state
  runStatus: RunStatus;
  runId?: string;
  outputUrl?: string;
  costUsd?: number;
  durationMs?: number;
  error?: string;
}

export type EsflowNode = Node<EsflowNodeData>;

// ─── Store ────────────────────────────────────────────────────────────────────

interface CanvasStore {
  projectId: string | null;
  projectName: string;
  nodes: EsflowNode[];
  edges: Edge[];

  // project
  setProject: (id: string, name: string) => void;

  // graph mutations
  onNodesChange: (changes: NodeChange<EsflowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  addNode: (
    kind: NodeKind,
    position?: { x: number; y: number },
    initialData?: Partial<EsflowNodeData>
  ) => void;
  deleteNode: (id: string) => void;

  // node data updates
  updateNodeData: (id: string, data: Partial<EsflowNodeData>) => void;
  setNodeRunStatus: (id: string, status: RunStatus, extra?: Partial<EsflowNodeData>) => void;

  // mark downstream nodes stale when an upstream node changes
  markDownstreamStale: (nodeId: string) => void;

  // serialise for save
  getGraph: () => { nodes: EsflowNode[]; edges: Edge[] };
  loadGraph: (nodes: EsflowNode[], edges: Edge[]) => void;
}

let nodeCounter = 0;

function makeNode(
  kind: NodeKind,
  position = { x: 200, y: 200 },
  initialData?: Partial<EsflowNodeData>
): EsflowNode {
  const id = `${kind}-${++nodeCounter}-${Date.now()}`;
  const def = NODE_DEFS[kind];
  return {
    id,
    type: kind, // maps to custom node component
    position,
    data: {
      kind,
      label: kind,
      runStatus: "idle",
      prompt: kind === "image-gen" || kind === "video-gen" ? "" : undefined,
      inputs: def.inputs,
      outputs: def.outputs,
      ...initialData,
    },
  };
}

export const useCanvasStore = create<CanvasStore>((set, get) => ({
  projectId: null,
  projectName: "Untitled",
  nodes: [],
  edges: [],

  setProject: (id, name) => set({ projectId: id, projectName: name }),

  onNodesChange: (changes) =>
    set((s) => ({ nodes: applyNodeChanges(changes, s.nodes) })),

  onEdgesChange: (changes) =>
    set((s) => ({ edges: applyEdgeChanges(changes, s.edges) })),

  onConnect: (connection) =>
    set((s) => {
      const newEdges = addEdge(
        { ...connection, style: { stroke: "#3b82f6", strokeWidth: 1.5 } },
        s.edges
      );
      // If connecting an already-finished source to an Output node, copy the URL
      // immediately so the user doesn't have to re-run.
      const source = s.nodes.find((n) => n.id === connection.source);
      const target = s.nodes.find((n) => n.id === connection.target);
      const sourceUrl = source?.data.outputUrl as string | undefined;
      if (target?.data.kind === "output" && sourceUrl) {
        return {
          edges: newEdges,
          nodes: s.nodes.map((n) =>
            n.id === target.id
              ? { ...n, data: { ...n.data, outputUrl: sourceUrl, runStatus: "done" } }
              : n
          ),
        };
      }
      return { edges: newEdges };
    }),

  addNode: (kind, position, initialData) =>
    set((s) => ({ nodes: [...s.nodes, makeNode(kind, position, initialData)] })),

  deleteNode: (id) =>
    set((s) => ({
      nodes: s.nodes.filter((n) => n.id !== id),
      edges: s.edges.filter((e) => e.source !== id && e.target !== id),
    })),

  updateNodeData: (id, data) =>
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...data } } : n
      ),
    })),

  setNodeRunStatus: (id, status, extra) =>
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, runStatus: status, ...extra } } : n
      ),
    })),

  markDownstreamStale: (nodeId) => {
    const { nodes, edges } = get();
    const visited = new Set<string>();
    const queue = [nodeId];
    // BFS downstream
    while (queue.length > 0) {
      const current = queue.shift()!;
      const downstream = edges
        .filter((e) => e.source === current)
        .map((e) => e.target);
      for (const d of downstream) {
        if (!visited.has(d)) {
          visited.add(d);
          queue.push(d);
        }
      }
    }
    if (visited.size === 0) return;
    set((s) => ({
      nodes: s.nodes.map((n) =>
        visited.has(n.id) ? { ...n, data: { ...n.data, runStatus: "stale" } } : n
      ),
    }));
  },

  getGraph: () => {
    const { nodes, edges } = get();
    return { nodes, edges };
  },

  loadGraph: (nodes, edges) => set({ nodes, edges }),
}));
