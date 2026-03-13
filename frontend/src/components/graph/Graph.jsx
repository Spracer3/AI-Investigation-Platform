import { useEffect, useRef, useMemo } from "react";
import CytoscapeComponent from "react-cytoscapejs";
import cytoscape from "cytoscape";

/* 
  DARK THEME GRAPH COLORS 
  Backgrounds are deep/dark (-950/-900) with slight transparency
  Borders are bright/neon (-500)
  Text is light (-200/100)
*/
const TYPE_STYLES = {
  PERSON: { 
    bg: "#1e1b4b",          // indigo-950
    border: "#6366f1",      // indigo-500
    text: "#e0e7ff"         // indigo-100
  },          
  ORGANIZATION: { 
    bg: "#022c22",          // emerald-950 
    border: "#10b981",      // emerald-500
    text: "#d1fae5"         // emerald-100
  },    
  LOCATION: { 
    bg: "#451a03",          // amber-950
    border: "#f59e0b",      // amber-500
    text: "#fef3c7"         // amber-100
  },         
  EVENT: { 
    bg: "#3b0764",          // purple-950
    border: "#a855f7",      // purple-500
    text: "#f3e8ff"         // purple-100
  },            
  ASSET: { 
    bg: "#431407",          // orange-950
    border: "#f97316",      // orange-500
    text: "#ffedd5"         // orange-100
  },            
  FINANCIAL_INSTRUMENT: { 
    bg: "#500724",        // pink-950
    border: "#ec4899",    // pink-500
    text: "#fce7f3"       // pink-100
  }, 
  DOCUMENT: { 
    bg: "#0f172a",          // slate-900
    border: "#475569",      // slate-600
    text: "#94a3b8"         // slate-400
  },         
  UNKNOWN: { 
    bg: "#020617",          // slate-950
    border: "#334155",      // slate-700
    text: "#64748b"         // slate-500
  },
};

const DEFAULT_STYLE = TYPE_STYLES.UNKNOWN;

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
  
  // Transform data for Cytoscape
  const elements = useMemo(() => {
    return [
      ...(nodes || []).map((n) => {
        const typeKey = (n.data?.type || "UNKNOWN").toUpperCase();
        const styleKey = TYPE_STYLES[typeKey] ? typeKey : "UNKNOWN";
        
        return {
          data: { 
            id: n.id, 
            label: n.data?.label ?? n.id, 
            type: styleKey 
          },
          classes: [
            `type-${styleKey}`,
            highlightedNodeSet.has(n.id) ? "highlighted" : "",
            selectedNodeId === n.id ? "selected" : "",
          ].filter(Boolean).join(" "),
        };
      }),
      ...(edges || []).map((e) => {
        const id = e.id ?? `${e.source}-${e.target}`;
        return {
          data: {
            id,
            source: e.source,
            target: e.target,
            label: e.label ?? "",
          },
          classes: [
            highlightedEdgeSet.has(id) ? "highlighted" : "",
          ].filter(Boolean).join(" "),
        };
      }),
    ];
  }, [nodes, edges, highlightedNodeSet, highlightedEdgeSet, selectedNodeId]);

  // Re-run layout when data changes
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !cy.nodes().length) return;
    
    // Simple layout adjustment to fit data
    cy.layout({ 
      name: "cose", 
      animate: false, 
      fit: true, 
      padding: 50,
      nodeRepulsion: 8000,
      idealEdgeLength: 100,
      componentSpacing: 40 
    }).run();
  }, [nodes.length, edges.length]); // Only re-run layout on count change to avoid jitter on selection

  // Generate dynamic stylesheet based on types
  const typeStyles = Object.entries(TYPE_STYLES).map(([key, style]) => ({
    selector: `node.type-${key}`,
    style: {
      "background-color": style.bg,
      "border-color": style.border,
      "color": style.text,
      "text-outline-color": style.bg,
      "text-outline-width": 2,
    },
  }));

  return (
    <div className="w-full h-full bg-slate-950">
      <CytoscapeComponent
        cy={(cy) => {
          cyRef.current = cy;
          if (!cy.scratch("_init")) {
            cy.scratch("_init", true);
            cy.on("tap", "node", (evt) => {
              const node = evt.target;
              if (onSelectNode) onSelectNode({ id: node.id(), ...node.data() });
            });
            // Click background to deselect
            cy.on("tap", (evt) => {
               if (evt.target === cy && onSelectNode) onSelectNode({ id: null });
            });
          }
        }}
        elements={elements}
        style={{ width: "100%", height: "100%" }}
        stylesheet={[
          // BASE NODE STYLE
          {
            selector: "node",
            style: {
              "background-color": DEFAULT_STYLE.bg,
              "border-width": 2,
              "border-style": "solid",
              "border-color": DEFAULT_STYLE.border,
              "label": "data(label)",
              "color": DEFAULT_STYLE.text,
              "font-size": 11,
              "font-weight": "bold",
              "text-valign": "center",
              "text-halign": "center",
              "text-max-width": 100,
              "text-wrap": "wrap",
              "width": "label",
              "height": "label",
              "padding": 12,
              "shape": "round-rectangle",
              "text-outline-color": DEFAULT_STYLE.bg,
              "text-outline-width": 2,
              "text-outline-opacity": 1,
              "overlay-opacity": 0, // remote tap highlight
            },
          },
          // BASE EDGE STYLE
          {
            selector: "edge",
            style: {
              "width": 1.5,
              "curve-style": "bezier",
              "line-color": "#334155", // slate-700
              "target-arrow-shape": "triangle",
              "target-arrow-color": "#334155", // slate-700
              "arrow-scale": 0.8,
              "label": "data(label)",
              "font-size": 9,
              "color": "#64748b", // slate-500
              "text-background-color": "#020617", // slate-950
              "text-background-opacity": 0.8,
              "text-background-padding": 3,
              "text-rotation": "autorotate",
              "overlay-opacity": 0,
            },
          },
          ...typeStyles,
          
          // NODE STATES
          {
            selector: "node.selected",
            style: {
              "border-width": 3,
              "border-color": "#ffffff",
              "shadow-blur": 15,
              "shadow-color": "#ffffff",
              "shadow-opacity": 0.4,
              "z-index": 999
            },
          },
          {
            selector: "node.highlighted",
            style: {
              "border-width": 3,
              "border-color": "#22c55e", // green-500
              "shadow-blur": 15,
              "shadow-color": "#22c55e",
              "shadow-opacity": 0.5,
              "transition-property": "border-color, shadow-blur, shadow-color",
              "transition-duration": "0.3s"
            },
          },

          // EDGE STATES
          {
            selector: "edge.highlighted",
            style: {
              "width": 3,
              "line-color": "#22c55e", // green-500
              "target-arrow-color": "#22c55e",
              "z-index": 999,
              "color": "#4ade80", // green-400
              "font-weight": "bold"
            },
          },
          {
             selector: ":selected", // Generic selection (Cytoscape built-in)
             style: {
                 "overlay-opacity": 0
             }
          }
        ]}
        layout={{ name: "cose", animate: false }} // Placeholder, effect runs on mount
      />
    </div>
  );
}
