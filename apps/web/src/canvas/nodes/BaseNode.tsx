"use client";

import { Handle, Position } from "@xyflow/react";
import type { ReactNode } from "react";
import type { PortDef, RunStatus } from "@esflows/types";
import { Icons } from "../icons";

interface ModelOption {
  id: string;
  label: string;
}

interface SettingsChip {
  // Plain button mode
  label?: string;
  onClick?: () => void;
  // Select mode — if `options` is provided, chip renders as a dropdown
  options?: ReadonlyArray<{ value: string; label?: string }>;
  value?: string;
  onChange?: (value: string) => void;
}

interface BaseNodeProps {
  kindLabel: string;
  kindIcon: ReactNode;
  modelLabel: string;
  status: RunStatus;
  body: ReactNode;

  // Prompt row (omit for Output)
  prompt?: string;
  promptPlaceholder?: string;
  onPromptChange?: (value: string) => void;
  onRun?: () => void;
  runDisabled?: boolean;

  // Settings chips
  models?: ReadonlyArray<ModelOption>;
  selectedModelId?: string;
  onModelChange?: (id: string) => void;
  chips?: SettingsChip[];

  // Actions
  onDownload?: () => void;
  onDelete?: () => void;

  // Ports
  inputs: PortDef[];
  outputs: PortDef[];

  // Width override
  width?: number;
  variant?: "image" | "video";
}

export function BaseNode({
  kindLabel,
  kindIcon,
  modelLabel,
  status,
  body,
  prompt,
  promptPlaceholder,
  onPromptChange,
  onRun,
  runDisabled,
  models,
  selectedModelId,
  onModelChange,
  chips = [],
  onDownload,
  onDelete,
  inputs,
  outputs,
  width = 280,
  variant = "image",
}: BaseNodeProps) {
  const running = status === "running" || status === "queued";

  return (
    <div className={"fn-card" + (variant === "video" ? " video-card" : "")} style={{ width }}>
      {/* Title strip above card */}
      <div className="fn-title">
        <span className="left">
          {kindIcon}
          {kindLabel}
        </span>
        <span className="right">{modelLabel}</span>
      </div>

      {/* Drag handle (visual only — ReactFlow handles dragging on the card body) */}
      <div className="fn-handle" title="Drag">
        {kindIcon}
      </div>

      {/* Body slot — preview, placeholder, loading, error */}
      {body}

      {/* Prompt row */}
      {onPromptChange && (
        <div className="fn-prompt nodrag">
          <span className="avatar">T</span>
          <textarea
            value={prompt ?? ""}
            placeholder={promptPlaceholder ?? "Describe…"}
            rows={prompt && prompt.length > 60 ? 3 : 1}
            onChange={(e) => onPromptChange(e.target.value)}
          />
          {onRun && (
            <button
              className={"fn-run" + (running ? " running" : "")}
              disabled={runDisabled}
              onClick={(e) => {
                e.stopPropagation();
                if (!running) onRun();
              }}
            >
              {running ? "Running" : "Run"}
              <Icons.Chevron size={11} className="chev" />
            </button>
          )}
        </div>
      )}

      {/* Settings chips below card */}
      <div className="fn-settings nodrag">
        {models && models.length > 0 ? (
          <div className="chip model-select">
            <select
              value={selectedModelId ?? models[0]!.id}
              onChange={(e) => onModelChange?.(e.target.value)}
              onClick={(e) => e.stopPropagation()}
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <Icons.Chevron size={11} className="chev" />
          </div>
        ) : modelLabel ? (
          <span className="chip">{modelLabel}</span>
        ) : null}
        {chips.map((c, i) =>
          c.options && c.options.length > 0 ? (
            <div key={i} className="chip model-select">
              <select
                value={c.value ?? c.options[0]!.value}
                onChange={(e) => c.onChange?.(e.target.value)}
                onClick={(e) => e.stopPropagation()}
              >
                {c.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label ?? opt.value}
                  </option>
                ))}
              </select>
              <Icons.Chevron size={11} className="chev" />
            </div>
          ) : (
            <button key={i} className="chip" onClick={c.onClick}>
              {c.label}
            </button>
          )
        )}
        {onDownload && (
          <button
            className="chip-icon"
            title="Download"
            onClick={(e) => {
              e.stopPropagation();
              onDownload();
            }}
          >
            <Icons.Download size={12} />
          </button>
        )}
        {onDelete && (
          <button
            className="chip-icon"
            title="Delete"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
          >
            <Icons.Trash size={12} />
          </button>
        )}
      </div>

      {/* Ports */}
      {inputs.map((port, i) => (
        <Handle
          key={port.id}
          type="target"
          id={port.id}
          position={Position.Left}
          style={{ top: inputs.length === 1 ? "50%" : `${30 + i * 24}px` }}
        />
      ))}
      {outputs.map((port, i) => (
        <Handle
          key={port.id}
          type="source"
          id={port.id}
          position={Position.Right}
          style={{ top: outputs.length === 1 ? "50%" : `${30 + i * 24}px` }}
        />
      ))}
    </div>
  );
}
