"use client";

import dynamic from "next/dynamic";

// Canvas must be client-only — React Flow measures DOM elements on mount
const Canvas = dynamic(() => import("@/canvas/Canvas"), {
  ssr: false,
  loading: () => (
    <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f7f7f7" }}>
      <span style={{ color: "#aaa", fontSize: 13 }}>Loading canvas…</span>
    </div>
  ),
});

export default function HomePage() {
  return <Canvas />;
}
