"use client";

import { useRef } from "react";
import type { NodeKind } from "@esflows/types";
import { Icons } from "./icons";

export type CanvasTool = "cursor" | "hand" | "comment";

interface BottomToolbarProps {
  tool: CanvasTool;
  onToolChange: (tool: CanvasTool) => void;
  onAddNode: (kind: NodeKind) => void;
  onUploadImage: (dataUrl: string, fileName: string) => void;
}

export function BottomToolbar({
  tool,
  onToolChange,
  onAddNode,
  onUploadImage,
}: BottomToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // reset so picking the same file again still fires
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Please pick an image file.");
      return;
    }
    const MAX_BYTES = 8 * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      alert("Image is larger than 8MB. Pick something smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl === "string") onUploadImage(dataUrl, file.name);
    };
    reader.onerror = () => alert("Failed to read file.");
    reader.readAsDataURL(file);
  }

  return (
    <div className="bottom-toolbar">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleFileChange}
      />
      <div className="tool-group">
        <button
          className={"tool-btn" + (tool === "cursor" ? " active" : "")}
          title="Select (V)"
          onClick={() => onToolChange("cursor")}
        >
          <Icons.Cursor size={16} />
        </button>
        <button
          className={"tool-btn" + (tool === "hand" ? " active" : "")}
          title="Pan (H)"
          onClick={() => onToolChange("hand")}
        >
          <Icons.Hand size={16} />
        </button>
        <button
          className={"tool-btn" + (tool === "comment" ? " active" : "")}
          title="Comment (C)"
          onClick={() => onToolChange("comment")}
        >
          <Icons.Comment size={16} />
        </button>
      </div>
      <div className="tool-group">
        <button className="tool-btn" title="Add Image" onClick={() => onAddNode("image-gen")}>
          <Icons.Image size={16} />
        </button>
        <button className="tool-btn" title="Add Video" onClick={() => onAddNode("video-gen")}>
          <Icons.Video size={16} />
        </button>
        <button className="tool-btn" title="Add Output" onClick={() => onAddNode("output")}>
          <Icons.Layers size={16} />
        </button>
        <button className="tool-btn disabled" title="Effect (coming soon)">
          <Icons.Sparkles size={16} />
        </button>
        <button className="tool-btn disabled" title="Text (coming soon)">
          <Icons.Text size={16} />
        </button>
        <button
          className="tool-btn"
          title="Upload image from your computer"
          onClick={() => fileInputRef.current?.click()}
        >
          <Icons.Upload size={16} />
        </button>
      </div>
    </div>
  );
}
