"use client";

import { type NodeProps } from "@xyflow/react";
import { BaseNode } from "./BaseNode";
import { useCanvasStore, type EsflowNode } from "../store";
import { NODE_DEFS } from "@esflows/types";
import { Icons } from "../icons";

export function UploadNode({ id, data }: NodeProps<EsflowNode>) {
  const { deleteNode } = useCanvasStore();
  const def = NODE_DEFS["upload"];
  const url = data.outputUrl as string | undefined;
  const fileName = (data.fileName as string | undefined) ?? "Uploaded";

  const body = (
    <div className={"fn-body" + (url ? " has-image" : "")}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={fileName} />
      ) : (
        <>
          <Icons.Upload size={22} />
          <div>No image</div>
        </>
      )}
    </div>
  );

  return (
    <BaseNode
      kindLabel="Upload"
      kindIcon={<Icons.Upload size={11} />}
      modelLabel={fileName}
      status={data.runStatus}
      body={body}
      onDownload={url ? () => window.open(url, "_blank") : undefined}
      onDelete={() => deleteNode(id)}
      inputs={def.inputs}
      outputs={def.outputs}
      variant="image"
    />
  );
}
