import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import {
  getCaseGraph,
  suggestLinks,
  applySuggestedLink,
  findHiddenConnections,
  askGraph,
  getGraphStatus,
  suggestNextSteps,
} from "../../api/graph";
import Graph from "./Graph";
import AnalyzePipeline from "./AnalyzePipeline";
import { GitBranch, Send, Loader, RefreshCw, BrainCircuit } from "lucide-react";
import ReactMarkdown from "react-markdown";

const GraphPanel = ({ caseId, onAnalyzeCase }) => {
  const queryClient = useQueryClient();
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [nextSteps, setNextSteps] = useState([]);
  const [highlightedNodeIds, setHighlightedNodeIds] = useState([]);
  const [highlightedEdgeIds, setHighlightedEdgeIds] = useState([]);
  const [askText, setAskText] = useState("");
  const [pathSteps, setPathSteps] = useState(null);
  const [askAnswer, setAskAnswer] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Fetch graph data
  const { data: graphData, isLoading: graphLoading, refetch: refetchGraph } = useQuery({
    queryKey: ["graph", caseId],
    queryFn: () => getCaseGraph(caseId),
    enabled: !!caseId,
  });

  // Poll analysis pipeline status while isAnalyzing
  const { data: pipelineStatus } = useQuery({
    queryKey: ["graphStatus", caseId],
    queryFn: () => getGraphStatus(caseId),
    enabled: isAnalyzing,
    refetchInterval: (query) => {
      const phase = query.state.data?.phase;
      // Only stop when job definitively finished — keep polling through "idle"
      // (job might not have been picked up by the queue processor yet)
      if (phase === "complete" || phase === "error") return false;
      return 2000;
    },
  });

  // Refetch graph when job completes (guard: only if we're actually analyzing)
  useEffect(() => {
    if (pipelineStatus?.phase === "complete" && isAnalyzing) {
      refetchGraph();
    }
  }, [pipelineStatus?.phase]);

  // Suggest links mutation
  const suggestMutation = useMutation({
    mutationFn: () => suggestLinks(caseId),
    onSuccess: (data) => {
      const suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
      setSuggestions(suggestions);
      toast.success(`Found ${suggestions.length} potential connections`);
    },
    onError: () => {
      toast.error("Failed to generate suggestions");
    },
  });

  // Apply suggested link mutation
  const applyMutation = useMutation({
    mutationFn: (data) => applySuggestedLink(caseId, data),
    onSuccess: (applied) => {
      setSuggestions((prev) =>
        prev.filter((s) => !(s.fromId === applied.fromId && s.toId === applied.toId))
      );
      refetchGraph();
      toast.success("Connection applied successfully");
    },
    onError: () => {
      toast.error("Failed to apply connection");
    },
  });

  // Find hidden connections mutation
  const hiddenMutation = useMutation({
    mutationFn: (data) => findHiddenConnections(caseId, data.startId, data.maxHops),
    onSuccess: (pathData) => {
      // Backend returns { path: { nodes, edges, steps, summary, significance } }
      const path = pathData.path || pathData;
      const { nodes: pathNodes, edges: pathEdges, steps, summary, significance } = path;
      setPathSteps({ nodes: pathNodes || [], edges: pathEdges || [], steps: steps || [], summary, significance });
      setHighlightedNodeIds((pathNodes || []).map((n) => n.id));
      setHighlightedEdgeIds((pathEdges || []).map((e) => e.id || `${e.source}-${e.target}`));
    },
    onError: () => {
      toast.error("No hidden connections found for this evidence item");
    },
  });

  // Ask graph mutation
  const askMutation = useMutation({
    mutationFn: () => askGraph(caseId, askText),
    onSuccess: (data) => {
      setAskAnswer({ question: askText, answer: data.answer, meta: data.data });
      setAskText("");
    },
    onError: () => {
      toast.error("Failed to process question");
    },
  });

  // Next Steps Mutation
  const nextStepsMutation = useMutation({
    mutationFn: () => suggestNextSteps(caseId),
    onSuccess: (data) => {
      setNextSteps(data.steps || []);
      toast.success("Generated investigative next steps");
    },
    onError: () => {
      toast.error("Failed to generate next steps");
    }
  });

  const handleAnalyzeClick = () => {
    // Clear stale status from any previous run so the new pipeline starts fresh
    queryClient.removeQueries({ queryKey: ["graphStatus", caseId] });
    setIsAnalyzing(true);
    onAnalyzeCase?.();
  };

  const handleSelectNode = (node) => {
    setSelectedNodeId(node.id);
    setPathSteps(null);
    setHighlightedNodeIds([]);
    setHighlightedEdgeIds([]);
  };

  const handleClearPath = () => {
    setPathSteps(null);
    setHighlightedNodeIds([]);
    setHighlightedEdgeIds([]);
  };

  const handleFindHidden = () => {
    if (!selectedNodeId) {
      toast.error("Please select a node first");
      return;
    }
    hiddenMutation.mutate({ startId: selectedNodeId, maxHops: 4 });
  };

  const handleApplySuggestion = (suggestion) => {
    applyMutation.mutate({
      fromId: suggestion.fromId,
      toId: suggestion.toId,
      relation: suggestion.relation,
    });
  };

  const handleDismiss = (suggestion) => {
    setSuggestions((prev) =>
      prev.filter((s) => !(s.fromId === suggestion.fromId && s.toId === suggestion.toId))
    );
  };

  const handleAskSubmit = () => {
    if (!askText.trim()) {
      toast.error("Please enter a question");
      return;
    }
    askMutation.mutate();
  };

  if (graphLoading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-gray-900">
        <Loader className="animate-spin text-indigo-500" size={32} />
      </div>
    );
  }

  const nodes = graphData?.nodes || [];
  const edges = graphData?.edges || [];

  return (
    <div className="w-full h-full flex gap-4 p-4 bg-gray-900">
      {/* Left Panel - Graph */}
      <div className="flex-1 relative bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
        <Graph
          nodes={nodes}
          edges={edges}
          onSelectNode={handleSelectNode}
          selectedNodeId={selectedNodeId}
          highlightedNodeIds={highlightedNodeIds}
          highlightedEdgeIds={highlightedEdgeIds}
        />

        {/* Pipeline overlay — shown while analyzing */}
        {isAnalyzing && (
          <AnalyzePipeline
            status={
              // Normalize "idle" (job not picked up yet) to look like queued step 1
              !pipelineStatus || pipelineStatus.phase === "idle"
                ? { phase: "queued", step: 1, detail: "Waiting for job to start..." }
                : pipelineStatus
            }
            onDone={() => {
              setIsAnalyzing(false);
              refetchGraph();
            }}
          />
        )}

        {/* Entity type legend */}
        {nodes.length > 0 && graphData?.mode === "entity" && (
          <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5 max-w-xs z-10">
            {[
              { type: "PERSON", color: "#3b82f6", label: "Person" },
              { type: "ORGANIZATION", color: "#22c55e", label: "Org" },
              { type: "LOCATION", color: "#eab308", label: "Location" },
              { type: "EVENT", color: "#a855f7", label: "Event" },
              { type: "ASSET", color: "#f97316", label: "Asset" },
              { type: "FINANCIAL_INSTRUMENT", color: "#ec4899", label: "Financial" },
            ].filter((item) => nodes.some((n) => n.data?.type === item.type)).map((item) => (
              <span
                key={item.type}
                className="flex items-center gap-1 bg-gray-900/80 px-2 py-0.5 rounded text-xs text-gray-200"
              >
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
            ))}
          </div>
        )}

        {/* Floating Toolbar */}
        <div className="absolute top-4 left-4 flex gap-2 bg-gray-800 rounded-lg border border-gray-700 p-3 shadow-lg z-10">
          <button
            onClick={handleAnalyzeClick}
            className="flex items-center gap-2 px-3 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
          >
            <GitBranch size={16} />
            <span className="text-sm font-medium">Analyze</span>
          </button>

          <button
            onClick={() => refetchGraph()}
            title="Refresh graph"
            className="flex items-center gap-2 px-3 py-2 bg-gray-700 text-white rounded hover:bg-gray-600"
          >
            <RefreshCw size={16} />
          </button>

          <button
            onClick={() => suggestMutation.mutate()}
            disabled={suggestMutation.isPending}
            className="flex items-center gap-2 px-3 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 disabled:opacity-50"
          >
            {suggestMutation.isPending ? (
              <Loader size={16} className="animate-spin" />
            ) : (
              <span className="text-sm font-medium">Suggest Links</span>
            )}
          </button>
        </div>
      </div>

      {/* Right Panel - Sidebar */}
      <div className="w-80 flex flex-col gap-4 overflow-y-auto">
        {/* Section 1: Node Info */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
          <h3 className="font-semibold text-white mb-2">Node Information</h3>

          {selectedNodeId ? (
            (() => {
              const selNode = nodes.find((n) => n.id === selectedNodeId);
              return (
            <>
              <div className="mb-3 p-2 bg-gray-700 rounded space-y-1">
                <p className="text-sm text-gray-300">
                  Selected:{" "}
                  <span className="text-indigo-400 font-bold">
                    {selNode?.data?.label || "Unknown"}
                  </span>
                </p>
                {selNode?.data?.type && selNode.data.type !== "DOCUMENT" && (
                  <p className="text-xs text-gray-400">
                    Type:{" "}
                    <span className="text-purple-300 font-medium">{selNode.data.type}</span>
                  </p>
                )}
                {selNode?.data?.evidenceTitles?.length > 0 && (
                  <div>
                    <p className="text-xs text-gray-400 mb-1">Found in:</p>
                    <div className="flex flex-wrap gap-1">
                      {selNode.data.evidenceTitles.map((title, i) => (
                        <span
                          key={i}
                          className="text-xs bg-gray-600 text-gray-200 px-1.5 py-0.5 rounded leading-tight"
                        >
                          {title}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={handleFindHidden}
                disabled={hiddenMutation.isPending}
                className="w-full px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 text-sm font-medium flex items-center justify-center gap-2"
              >
                {hiddenMutation.isPending ? (
                  <Loader size={14} className="animate-spin" />
                ) : (
                  "Find Hidden Connections"
                )}
              </button>

              {pathSteps && (
                <div className="mt-4 p-3 bg-gray-700 rounded border border-blue-500">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold text-blue-300">Hidden Connection Found</p>
                    {pathSteps.significance && (
                      <span className={`text-xs px-2 py-0.5 rounded font-bold ${
                        pathSteps.significance === "HIGH" ? "bg-red-600 text-white" :
                        pathSteps.significance === "MEDIUM" ? "bg-yellow-600 text-white" :
                        "bg-gray-600 text-gray-200"
                      }`}>{pathSteps.significance}</span>
                    )}
                  </div>
                  {pathSteps.summary && (
                    <p className="text-xs text-gray-200 mb-3 leading-relaxed">{pathSteps.summary}</p>
                  )}
                  {pathSteps.steps && pathSteps.steps.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-gray-400 mb-1">Connection path:</p>
                      {pathSteps.steps.map((step, idx) => (
                        <div key={idx} className="text-xs text-blue-100 bg-gray-800 rounded px-2 py-1 leading-relaxed">
                          {idx + 1}. {step}
                        </div>
                      ))}
                    </div>
                  )}
                  <button
                    onClick={handleClearPath}
                    className="mt-3 text-xs text-gray-500 hover:text-gray-300 underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </>
              );
            })()
          ) : (
            <p className="text-xs text-gray-400">Select a node to view details</p>
          )}
        </div>

        {/* Section: AI Next Steps */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
             <h3 className="font-semibold text-white flex items-center gap-2">
               <BrainCircuit size={18} className="text-emerald-400" />
               AI Suggested Next Steps
             </h3>
             <button 
                onClick={() => nextStepsMutation.mutate()}
                disabled={nextStepsMutation.isPending}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 py-1 rounded transition-colors disabled:opacity-50"
             >
               {nextStepsMutation.isPending ? "Thinking..." : "Get Next Steps"}
             </button>
          </div>
          
          {nextSteps.length > 0 ? (
            <ul className="space-y-2 mt-2">
              {nextSteps.map((step, idx) => (
                <li key={idx} className="bg-gray-700/50 p-2 rounded text-xs text-gray-300 border border-gray-600/50 flex gap-2">
                  <span className="text-emerald-400">•</span>
                  {step}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-gray-500 text-xs italic py-2">
              Click to get AI-driven investigative leads based on the current evidence graph.
            </div>
          )}
        </div>

        {/* Section 2: Suggestions */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
          <h3 className="font-semibold text-white mb-2">
            Suggested Connections ({suggestions.length})
          </h3>

          {suggestions.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {suggestions.map((sugg, idx) => (
                <div
                  key={idx}
                  className="p-2 bg-gray-700 rounded border border-gray-600 text-xs"
                >
                  <p className="mb-2 text-gray-200">
                    <span className="text-amber-400 font-semibold">
                      {nodes.find((n) => n.id === sugg.fromId)?.data?.label || sugg.fromId}
                    </span>
                    <span className="text-gray-400 mx-1">→</span>
                    <span className="text-amber-300 font-semibold">{sugg.relation}</span>
                    <span className="text-gray-400 mx-1">→</span>
                    <span className="text-amber-400 font-semibold">
                      {nodes.find((n) => n.id === sugg.toId)?.data?.label || sugg.toId}
                    </span>
                  </p>

                  {sugg.reason && (
                    <p className="mb-2 text-gray-400 italic">{sugg.reason}</p>
                  )}

                  <div className="flex gap-2">
                    <button
                      onClick={() => handleApplySuggestion(sugg)}
                      disabled={applyMutation.isPending}
                      className="flex-1 px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50 text-xs font-medium"
                    >
                      {applyMutation.isPending ? "Applying..." : "Apply"}
                    </button>
                    <button
                      onClick={() => handleDismiss(sugg)}
                      className="flex-1 px-2 py-1 bg-gray-600 text-white rounded hover:bg-gray-500 text-xs font-medium"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400">
              Click "Suggest Links" to generate AI-powered connections
            </p>
          )}
        </div>

        {/* Section 3: Ask Investigation */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-4">
          <h3 className="font-semibold text-white mb-2">Ask Investigation</h3>
          <p className="text-xs text-gray-400 mb-3">
            Ask anything about this case — suspects, timelines, connections between evidence.
          </p>

          <div className="space-y-2">
            <input
              type="text"
              value={askText}
              onChange={(e) => setAskText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !askMutation.isPending && handleAskSubmit()}
              placeholder="e.g. Who are the suspects? What happened on March 10?"
              className="w-full px-3 py-2 bg-gray-700 text-white rounded border border-gray-600 placeholder-gray-400 focus:outline-none focus:border-indigo-500 text-sm"
            />

            <button
              onClick={handleAskSubmit}
              disabled={askMutation.isPending || !askText.trim()}
              className="w-full px-3 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 disabled:opacity-50 font-medium flex items-center justify-center gap-2"
            >
              {askMutation.isPending ? (
                <>
                  <Loader size={14} className="animate-spin" />
                  <span className="text-sm">Analyzing evidence...</span>
                </>
              ) : (
                <>
                  <Send size={14} />
                  <span className="text-sm">Ask</span>
                </>
              )}
            </button>
          </div>

          {askAnswer && (
            <div className="mt-3 p-3 bg-gray-700 rounded border border-indigo-500">
              <p className="text-xs font-semibold text-indigo-300 mb-2">Q: {askAnswer.question}</p>
              <div className="text-xs text-gray-200 leading-relaxed overflow-x-auto">
                <ReactMarkdown className="prose prose-sm prose-invert max-w-none">
                  {askAnswer.answer}
                </ReactMarkdown>
              </div>
              {askAnswer.meta && (
                <p className="text-xs text-gray-500 mt-2">
                  Based on {askAnswer.meta.evidenceCount} evidence items
                  {askAnswer.meta.relationshipsFound > 0 && ` · ${askAnswer.meta.relationshipsFound} relationships`}
                </p>
              )}
              <button
                onClick={() => setAskAnswer(null)}
                className="mt-2 text-xs text-gray-500 hover:text-gray-300 underline"
              >
                Clear answer
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GraphPanel;
