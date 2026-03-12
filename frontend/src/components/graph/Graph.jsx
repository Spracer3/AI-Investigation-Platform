import { useRef, useEffect } from "react";
import CytoscapeComponent from "react-cytoscapejs";
import cytoscape from "cytoscape";

// Color palette by entity type
const TYPE_COLORS = {
  PERSON: { bg: "#dbeafe", border: "#3b82f6", text: "#1e3a8a" },          // blue
  ORGANIZATION: { bg: "#dcfce7", border: "#22c55e", text: "#14532d" },     // green
  LOCATION: { bg: "#fef9c3", border: "#eab308", text: "#713f12" },         // yellow
  EVENT: { bg: "#f3e8ff", border: "#a855f7", text: "#4a1d96" },            // purple
  ASSET: { bg: "#ffedd5", border: "#f97316", text: "#7c2d12" },            // orange
  FINANCIAL_INSTRUMENT: { bg: "#fce7f3", border: "#ec4899", text: "#831843" }, // pink
  DOCUMENT: { bg: "#f1f5f9", border: "#64748b", text: "#1e293b" },         // gray
  UNKNOWN: { bg: "#ffffff", border: "#334155", text: "#0f172a" },
};

function typeClass(type) {
  const key = (type || "UNKNOWN").toUpperCase();
  return TYPE_COLORS[key] ? `type-${key.toLowerCase()}` : "type-unknown";
}

export default function Graph({
  nodes,
  edges,
  onSelectNode,
  selectedNodeId,
  highlightedNodeIds = [],
  highlightedEdgeIds = [],
}) {
  const cyRef = useRef(null);
  const highlightedNodeSet = new Set(highlightedNodeIds || []);
  const highlightedEdgeSet = new Set(highlightedEdgeIds || []);

  // Re-run layout every time nodes or edges are replaced (e.g. after Analyze refetch)
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || cy.nodes().length === 0) return;
    cy.layout({ name: "cose", animate: false, fit: true, padding: 30 }).run();
    setTimeout(() => cy.fit(undefined, 30), 80);
  }, [nodes, edges]);

  const elements = [
    ...(nodes || []).map((n) => ({
      data: { id: n.id, label: n.data?.label ?? n.id, type: n.data?.type || "UNKNOWN" },
      classes: [
        typeClass(n.data?.type),
        highlightedNodeSet.has(n.id) ? "hl" : "",
        selectedNodeId === n.id ? "sel" : "",
      ]
        .filter(Boolean)
        .join(" "),
    })),
    ...(edges || []).map((e) => ({
      data: {
        id: e.id ?? `${e.source}-${e.target}`,
        source: e.source,
        target: e.target,
        label: e.label ?? "",
      },
      classes: [
        highlightedEdgeSet.has(e.id ?? `${e.source}-${e.target}`)
          ? "hl"
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    })),
  ];

  // Build per-type stylesheet entries
  const typeStylesheet = Object.entries(TYPE_COLORS).map(([key, colors]) => ({
    selector: `node.type-${key.toLowerCase()}`,
    style: {
      "background-color": colors.bg,
      "border-color": colors.border,
      color: colors.text,
    },
  }));

  return (
    <div style={{ width: "100%", height: "100%" }}>
      <CytoscapeComponent
        cy={(cy) => {
          cyRef.current = cy;
          if (!cy.scratch("_nodeTapBound")) {
            cy.scratch("_nodeTapBound", true);
            cy.on("tap", "node", (evt) => {
              const node = evt.target;
              const id = node?.data?.("id");
              const label = node?.data?.("label");
              if (onSelectNode && id) onSelectNode({ id, label });
            });
          }
        }}
        cyto={cytoscape}
        elements={elements}
        layout={{ name: "cose", animate: false, fit: true, padding: 30 }}
        style={{ width: "100%", height: "100%" }}
        stylesheet={[
          {
            selector: "node",
            style: {
              "background-color": "#ffffff",
              "border-width": 2,
              "border-color": "#334155",
              label: "data(label)",
              color: "#0f172a",
              "font-size": 10,
              "text-wrap": "wrap",
              "text-max-width": 120,
              "text-valign": "center",
              "text-halign": "center",
              padding: 8,
              shape: "round-rectangle",
            },
          },
          ...typeStylesheet,
          {
            selector: "node.hl",
            style: {
              "border-width": 3,
              "border-color": "#22c55e",
              "background-color": "#ecfccb",
            },
          },
          {
            selector: "node.sel",
            style: { "border-width": 3, "border-color": "#3b82f6" },
          },
          {
            selector: "edge",
            style: {
              "curve-style": "bezier",
              "line-color": "#94a3b8",
              "target-arrow-color": "#94a3b8",
              "target-arrow-shape": "triangle",
              "arrow-scale": 0.8,
              width: 1.5,
              label: "data(label)",
              "font-size": 9,
              color: "#e2e8f0",
              "text-background-color": "#0f172a",
              "text-background-opacity": 0.8,
              "text-background-padding": 2,
              "text-rotation": "autorotate",
            },
          },
          {
            selector: "edge.hl",
            style: {
              "line-color": "#22c55e",
              "target-arrow-color": "#22c55e",
              width: 3.5,
            },
          },
          {
            selector: ":selected",
            style: {
              "border-width": 2,
              "border-color": "#2563eb",
              "line-color": "#60a5fa",
              "target-arrow-color": "#60a5fa",
            },
          },
        ]}
      />
    </div>
  );
}
