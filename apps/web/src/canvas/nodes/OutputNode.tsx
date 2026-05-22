"use client";

import { type NodeProps } from "@xyflow/react";
import { BaseNode } from "./BaseNode";
import { useCanvasStore, type EsflowNode } from "../store";
import { NODE_DEFS } from "@esflows/types";
import { Icons } from "../icons";

export function OutputNode({ id, data }: NodeProps<EsflowNode>) {
  const { deleteNode } = useCanvasStore();
  const def = NODE_DEFS["output"];
  const url = data.outputUrl as string | undefined;
  const isVideo = !!url && /\.(mp4|webm)(\?|$)/i.test(url);

  const body = (
    <div className={"fn-body" + (isVideo ? " video" : "") + (url ? " has-image" : "")}>
      {url ? (
        isVideo ? (
          <>
            <video src={url} controls />
            <div className="fn-video-play">
              <Icons.Play size={22} />
            </div>
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="output" />
        )
      ) : (
        <>
          <Icons.Layers size={22} />
          <div>Connect an output here</div>
        </>
      )}
    </div>
  );

  return (
    <BaseNode
      kindLabel="Output"
      kindIcon={<Icons.Layers size={11} />}
      modelLabel="Preview"
      status={data.runStatus}
      body={body}
      onDownload={url ? () => window.open(url, "_blank") : undefined}
      onDelete={() => deleteNode(id)}
      inputs={def.inputs}
      outputs={def.outputs}
    />
  );
}
