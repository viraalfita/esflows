"use client";

import { type NodeProps } from "@xyflow/react";
import { BaseNode } from "./BaseNode";
import { useCanvasStore, type EsflowNode } from "../store";
import { trpc } from "@/lib/trpc/client";
import { NODE_DEFS, MODEL_REGISTRY } from "@esflows/types";
import { Icons } from "../icons";

const MODELS = MODEL_REGISTRY["image-gen"];

const ASPECT_OPTIONS = [
  { value: "16:9" },
  { value: "9:16" },
  { value: "1:1" },
  { value: "4:3" },
  { value: "3:4" },
];
const RES_OPTIONS = [{ value: "1K" }, { value: "2K" }, { value: "4K" }];

export function ImageGenNode({ id, data }: NodeProps<EsflowNode>) {
  const {
    deleteNode,
    setNodeRunStatus,
    updateNodeData,
    markDownstreamStale,
    projectId,
    nodes,
    edges,
  } = useCanvasStore();
  const def = NODE_DEFS["image-gen"];

  const selectedModelId = (data.model as string | undefined) ?? MODELS[0].id;
  const modelLabel =
    MODELS.find((m) => m.id === selectedModelId)?.label ?? selectedModelId;

  const enqueue = trpc.runs.enqueue.useMutation({
    onSuccess: ({ runId }) => setNodeRunStatus(id, "queued", { runId }),
    onError: (err) => setNodeRunStatus(id, "error", { error: err.message }),
  });

  const isRunning = data.runStatus === "running" || data.runStatus === "queued";
  const outputUrl = data.outputUrl as string | undefined;
  const errorMsg = data.error as string | undefined;
  const aspectRatio = (data.aspectRatio as string | undefined) ?? "16:9";
  const resolution = (data.resolution as string | undefined) ?? "1K";

  // If something is wired into the image input port and has a URL, use it as
  // the reference image (image-to-image mode).
  const refImageUrl = (() => {
    const edge = edges.find((e) => e.target === id && e.targetHandle === "image");
    if (!edge) return undefined;
    const source = nodes.find((n) => n.id === edge.source);
    const url = source?.data.outputUrl as string | undefined;
    return url || undefined;
  })();

  function handleRun() {
    if (!projectId) return;
    const prompt = ((data.prompt as string) ?? "").trim();
    if (!prompt) {
      alert("Add a prompt first.");
      return;
    }
    setNodeRunStatus(id, "queued");
    enqueue.mutate({
      projectId,
      nodeId: id,
      payload: {
        nodeKind: "image-gen",
        prompt,
        model: selectedModelId,
        ...(refImageUrl ? { imageUrl: refImageUrl } : {}),
        aspectRatio,
        resolution,
      },
    });
  }

  const body = (
    <div className={"fn-body" + (isRunning ? " loading" : outputUrl ? " has-image" : "")}>
      {data.runStatus === "error" && errorMsg ? (
        <div className="fn-error">
          <div className="icon">
            <Icons.Alert size={16} />
          </div>
          <div className="title">Generation failed</div>
          <div className="desc">{errorMsg}</div>
        </div>
      ) : isRunning ? null : outputUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={outputUrl} alt="output" />
      ) : (
        <>
          <Icons.Image size={22} />
          <div>Your generation will appear here</div>
        </>
      )}
    </div>
  );

  return (
    <BaseNode
      kindLabel="Image"
      kindIcon={<Icons.Image size={11} />}
      modelLabel={modelLabel}
      status={data.runStatus}
      body={body}
      prompt={(data.prompt as string) ?? ""}
      promptPlaceholder="Describe the image…"
      onPromptChange={(value) => {
        updateNodeData(id, { prompt: value });
        markDownstreamStale(id);
      }}
      onRun={handleRun}
      runDisabled={isRunning}
      models={MODELS}
      selectedModelId={selectedModelId}
      onModelChange={(modelId) => updateNodeData(id, { model: modelId })}
      chips={[
        {
          options: ASPECT_OPTIONS,
          value: aspectRatio,
          onChange: (v) => updateNodeData(id, { aspectRatio: v }),
        },
        {
          options: RES_OPTIONS,
          value: resolution,
          onChange: (v) => updateNodeData(id, { resolution: v }),
        },
      ]}
      onDownload={outputUrl ? () => window.open(outputUrl, "_blank") : undefined}
      onDelete={() => deleteNode(id)}
      inputs={def.inputs}
      outputs={def.outputs}
      variant="image"
    />
  );
}
