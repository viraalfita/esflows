"use client";

import {
  ReactFlow,
  Background,
  BackgroundVariant,
  type NodeTypes,
  type Edge,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useState } from "react";
import { useCanvasStore, type EsflowNode } from "./store";
import { ImageGenNode } from "./nodes/ImageGenNode";
import { VideoGenNode } from "./nodes/VideoGenNode";
import { OutputNode } from "./nodes/OutputNode";
import { UploadNode } from "./nodes/UploadNode";
import { Toolbar } from "./Toolbar";
import { BottomToolbar, type CanvasTool } from "./BottomToolbar";
import { trpc } from "@/lib/trpc/client";
import type { NodeKind } from "@esflows/types";

const nodeTypes: NodeTypes = {
  "image-gen": ImageGenNode as never,
  "video-gen": VideoGenNode as never,
  output: OutputNode as never,
  upload: UploadNode as never,
};

const DEFAULT_PROJECT_NAME = "Untitled Flow";
const DEFAULT_VIEWPORT: Viewport = { x: 0, y: 0, zoom: 0.85 };

export default function Canvas() {
  const {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    onConnect,
    projectId,
    projectName,
    setProject,
    addNode,
    getGraph,
    setNodeRunStatus,
    updateNodeData,
    loadGraph,
  } = useCanvasStore();

  const [tool, setTool] = useState<CanvasTool>("cursor");
  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT);

  const projectList = trpc.projects.list.useQuery(undefined, { enabled: !projectId });

  const createProject = trpc.projects.create.useMutation({
    onSuccess: ({ id }) => setProject(id, DEFAULT_PROJECT_NAME),
  });

  const saveProject = trpc.projects.save.useMutation();

  const runningNodes = nodes.filter(
    (n) => n.data.runStatus === "running" || n.data.runStatus === "queued"
  );
  const pollRunId = (runningNodes[0]?.data.runId as string | undefined) ?? "";

  const pollRun = trpc.runs.get.useQuery(
    { id: pollRunId },
    { enabled: pollRunId !== "", refetchInterval: 1500 }
  );

  useEffect(() => {
    const run = pollRun.data;
    if (!run) return;

    const node = nodes.find((n) => n.data.runId === run.id);
    if (!node) return;

    if (run.status === "running" && node.data.runStatus !== "running") {
      setNodeRunStatus(node.id, "running");
    }

    if (run.status === "done" && node.data.runStatus !== "done") {
      setNodeRunStatus(node.id, "done", {
        outputUrl: run.outputUrl ?? undefined,
        costUsd: run.costUsd ?? undefined,
        durationMs: run.durationMs ?? undefined,
      });

      if (run.outputUrl) {
        const downstreamOutputIds = edges
          .filter((e) => e.source === node.id)
          .map((e) => e.target)
          .filter((targetId) => {
            const target = nodes.find((n) => n.id === targetId);
            return target?.data.kind === "output";
          });

        for (const outId of downstreamOutputIds) {
          updateNodeData(outId, { outputUrl: run.outputUrl, runStatus: "done" });
        }
      }
    }

    if (run.status === "error" && node.data.runStatus !== "error") {
      setNodeRunStatus(node.id, "error", { error: run.error ?? "Unknown error" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pollRun.data]);

  useEffect(() => {
    if (projectId) return;
    const list = projectList.data;
    if (!list) return;
    if (list.length === 0) {
      createProject.mutate({ name: DEFAULT_PROJECT_NAME });
      return;
    }
    const latest = [...list].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    )[0];
    if (!latest) return;
    try {
      const graph = JSON.parse(latest.graph) as { nodes: EsflowNode[]; edges: Edge[] };
      loadGraph(graph.nodes ?? [], graph.edges ?? []);
      setProject(latest.id, latest.name);
    } catch (err) {
      console.error("Failed to parse project graph", err);
      createProject.mutate({ name: DEFAULT_PROJECT_NAME });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectList.data]);

  const handleSave = useCallback(() => {
    if (!projectId) return;
    saveProject.mutate({ id: projectId, graph: getGraph() });
  }, [projectId, getGraph, saveProject]);

  const handleAddNode = useCallback(
    (kind: NodeKind) => {
      addNode(kind, {
        x: -viewport.x / viewport.zoom + 200,
        y: -viewport.y / viewport.zoom + 120,
      });
    },
    [addNode, viewport]
  );

  const handleUploadImage = useCallback(
    (dataUrl: string, fileName: string) => {
      addNode(
        "upload",
        {
          x: -viewport.x / viewport.zoom + 200,
          y: -viewport.y / viewport.zoom + 120,
        },
        { runStatus: "done", outputUrl: dataUrl, fileName }
      );
    },
    [addNode, viewport]
  );

  const zoomPct = Math.round(viewport.zoom * 100);

  return (
    <div style={{ position: "relative", width: "100vw", height: "100vh" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        defaultViewport={DEFAULT_VIEWPORT}
        onMove={(_, vp) => setViewport(vp)}
        panOnDrag
        nodesDraggable={tool !== "hand"}
        deleteKeyCode={["Backspace", "Delete"]}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#d4d4d4" />
      </ReactFlow>

      <Toolbar
        projectName={projectName}
        onProjectNameChange={(name) => {
          if (projectId && name && name !== projectName) {
            setProject(projectId, name);
          }
        }}
        zoomPct={zoomPct}
        onZoomReset={() => setViewport({ ...viewport, zoom: 1 })}
        onSave={handleSave}
        isSaving={saveProject.isPending}
      />

      <BottomToolbar
        tool={tool}
        onToolChange={setTool}
        onAddNode={handleAddNode}
        onUploadImage={handleUploadImage}
      />

      <button className="feedback" title="Feedback">
        Feedback
      </button>
    </div>
  );
}
