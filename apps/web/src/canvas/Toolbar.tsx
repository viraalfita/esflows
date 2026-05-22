"use client";

import { Icons } from "./icons";

interface ToolbarProps {
  projectName: string;
  onProjectNameChange?: (name: string) => void;
  zoomPct: number;
  onZoomReset?: () => void;
  onSave: () => void;
  isSaving: boolean;
}

export function Toolbar({
  projectName,
  onProjectNameChange,
  zoomPct,
  onZoomReset,
  onSave,
  isSaving,
}: ToolbarProps) {
  return (
    <div className="topbar">
      <div className="tb-left">
        <div className="tb-pill">
          <Icons.Pause size={14} />
          <span style={{ fontWeight: 600 }}>Flows</span>
          <span className="sep" />
          <span
            className="flow-name"
            contentEditable
            suppressContentEditableWarning
            onBlur={(e) => onProjectNameChange?.(e.currentTarget.textContent ?? "")}
          >
            {projectName}
          </span>
        </div>
      </div>
      <div className="tb-right">
        <button className="tb-btn has-text" onClick={onZoomReset} title="Reset zoom">
          {zoomPct}% <Icons.Chevron size={12} className="chev" />
        </button>
        <button className="tb-btn" title="Sync">
          <Icons.Cloud size={16} />
        </button>
        <button className="tb-btn" title="Comments">
          <Icons.Comment size={16} />
        </button>
        <button className="tb-btn" title="Library">
          <Icons.Folder size={16} />
        </button>
        <button className="tb-btn" title="History">
          <Icons.Refresh size={16} />
        </button>
        <button
          className={"tb-btn has-text share" + (isSaving ? " disabled" : "")}
          onClick={onSave}
          title={isSaving ? "Saving…" : "Save"}
        >
          {isSaving ? "Saving…" : "Save"}
        </button>
        <div className="tb-avatar">
          V
          <span className="dot" />
        </div>
      </div>
    </div>
  );
}
