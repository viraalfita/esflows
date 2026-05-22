"use client";

import { type NodeProps } from "@xyflow/react";
import { BaseNode } from "./BaseNode";
import { useCanvasStore, type EsflowNode } from "../store";
import { trpc } from "@/lib/trpc/client";
import { NODE_DEFS, MODEL_REGISTRY } from "@esflows/types";
import { Icons } from "../icons";

const MODELS = MODEL_REGISTRY["video-gen"];

const ASPECT_OPTIONS = [
  { value: "16:9" },
  { value: "9:16" },
  { value: "1:1" },
];
const RES_OPTIONS = [
  { value: "480p" },
  { value: "720p" },
  { value: "1080p" },
];
const DURATION_OPTIONS = [
  { value: "4s" },
  { value: "5s" },
  { value: "8s" },
  { value: "12s" },
];

export function VideoGenNode({ id, data }: NodeProps<EsflowNode>) {
  const { deleteNode, setNodeRunStatus, updateNodeData, markDownstreamStale, projectId } =
    useCanvasStore();
  const def = NODE_DEFS["video-gen"];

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
  const resolution = (data.resolution as string | undefined) ?? "720p";
  const duration = (data.duration as string | undefined) ?? "4s";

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
        nodeKind: "video-gen",
        prompt,
        model: selectedModelId,
        aspectRatio,
        resolution,
        duration,
      },
    });
  }

  const body = (
    <div
      className={
        "fn-body video" + (isRunning ? " loading" : outputUrl ? " has-image" : "")
      }
    >
      {data.runStatus === "error" && errorMsg ? (
        <div className="fn-error">
          <div className="icon">
            <Icons.Alert size={16} />
          </div>
          <div className="title">Generation failed</div>
          <div className="desc">{errorMsg}</div>
        </div>
      ) : isRunning ? null : outputUrl ? (
        <>
          <video src={outputUrl} controls />
          <div className="fn-video-play">
            <Icons.Play size={22} />
          </div>
        </>
      ) : (
        <>
          <Icons.Video size={22} />
          <div>Your generation will appear here</div>
        </>
      )}
    </div>
  );

  return (
    <BaseNode
      kindLabel="Video"
      kindIcon={<Icons.Video size={11} />}
      modelLabel={modelLabel}
      status={data.runStatus}
      body={body}
      prompt={(data.prompt as string) ?? ""}
      promptPlaceholder="Describe the video…"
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
        {
          options: DURATION_OPTIONS,
          value: duration,
          onChange: (v) => updateNodeData(id, { duration: v }),
        },
      ]}
      onDownload={outputUrl ? () => window.open(outputUrl, "_blank") : undefined}
      onDelete={() => deleteNode(id)}
      inputs={def.inputs}
      outputs={def.outputs}
      width={300}
      variant="video"
    />
  );
}
