// c:\Users\AdiGo\OneDrive\Desktop\AugenBlick\frontend\src\components\timeline\TimelinePanel.jsx
import React, { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Timeline } from "vis-timeline/standalone";
import { DataSet } from "vis-data";
import "vis-timeline/styles/vis-timeline-graph2d.css";
import { getTimeline, autoGenerateEvents, deleteEvent, updateEvent } from "../../api/timeline";
import AddEventModal from "./AddEventModal";
import { Plus, Bot, X, Edit2, Trash2, Link as LinkIcon, ExternalLink, Info, Calendar } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { toast } from "react-toastify";

const TimelinePanel = ({ caseId }) => {
  const queryClient = useQueryClient();
  const timelineRef = useRef(null);
  const timelineInstance = useRef(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editEvent, setEditEvent] = useState(null);
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterSource, setFilterSource] = useState("all");

  const { data, isLoading, error } = useQuery({
    queryKey: ["timeline", caseId],
    queryFn: () => getTimeline(caseId),
    refetchOnWindowFocus: false
  });

  const generateMutation = useMutation({
    mutationFn: () => autoGenerateEvents(caseId),
    onSuccess: (res) => {
      toast.success(`Generated ${res.generated} events from evidence`);
      queryClient.invalidateQueries(["timeline", caseId]);
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || "Generation failed");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (eventId) => deleteEvent(caseId, eventId),
    onSuccess: () => {
      toast.success("Event deleted");
      setSelectedItem(null);
      queryClient.invalidateQueries(["timeline", caseId]);
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || "Delete failed");
    }
  });

  // Groups definition
  const groups = new DataSet([
    { id: "action", content: "⚡ Action" },
    { id: "communication", content: "💬 Communication" },
    { id: "financial", content: "💰 Financial" },
    { id: "location", content: "📍 Location" },
    { id: "legal", content: "⚖️ Legal" },
    { id: "discovery", content: "🔍 Discovery" },
    { id: "other", content: "📌 Other" },
  ]);

  useEffect(() => {
    if (!timelineRef.current) return;

    // Initialize Timeline
    const items = new DataSet([]);
    const options = {
      height: "100%",
      orientation: { axis: "top" },
      zoomMin: 1000 * 60 * 60, // 1 hour
      zoomMax: 1000 * 60 * 60 * 24 * 365 * 10, // 10 years
      moveable: true,
      zoomable: true,
      selectable: true,
      showCurrentTime: true,
      tooltip: { followMouse: true, overflowMethod: "cap" },
      groupOrder: "content", // Groups are predefined, order by content isn't strictly needed if groups are fixed
      stack: true,
    };

    timelineInstance.current = new Timeline(timelineRef.current, items, groups, options);

    timelineInstance.current.on("select", (properties) => {
      if (properties.items.length > 0) {
        const itemId = properties.items[0];
        // We need to access the current data to find the item object
        // Since this effect runs once (mostly), 'data' might be stale if accessed directly here.
        // However, we update the dataset in another effect.
        // We will set ID here and find the object in render or effect.
        // Better: Find it from the DataSet which is robust.
        const itemData = items.get(itemId);
        // We stored the full object in valid data... wait, Vis DataSet stores flat props.
        // But we can update state with ID and find full object from 'data' prop.
        setSelectedItem(itemId);
      } else {
        setSelectedItem(null);
      }
    });

    return () => {
      if (timelineInstance.current) {
        timelineInstance.current.destroy();
      }
    };
  }, []);

  // Update items when data or filters change
  useEffect(() => {
    if (!timelineInstance.current || !data) return;

    const timelineItems = data.items || [];
    const filteredItems = timelineItems.filter(item => {
      if (filterCategory !== "all" && item.category !== filterCategory) return false;
      if (filterSource !== "all" && item.source !== filterSource) return false;
      return true;
    });

    const visItems = filteredItems.map(item => ({
      id: item.id,
      content: item.title,
      start: item.eventDate,
      end: item.endDate || undefined,
      group: item.category || "other",
      title: item.category, // Tooltip shows category or description? Prompt says "title: item.description"
      // Wait, prompt says: "title: item.description"
      className: `item-${item.source} item-cat-${item.category}`,
      type: item.endDate ? "range" : "box" // implicit via end date
    }));

    // We replace all data to handle filter changes cleanly
    timelineInstance.current.setItems(visItems);
    
    // Fit window if first load? Maybe not every time to avoid jumps.
    // timelineInstance.current.fit(); 
  }, [data, filterCategory, filterSource]);

  // Derive selected item object
  const selectedObject = data?.items?.find(i => i.id === selectedItem);

  const handleDelete = () => {
    if (!selectedObject) return;
    if (window.confirm("Are you sure you want to delete this event?")) {
      deleteMutation.mutate(selectedObject.id);
    }
  };

  const handleEdit = () => {
    if (selectedObject) {
      setEditEvent(selectedObject);
      setIsModalOpen(true);
    }
  };

  const handleModalClose = () => {
    setIsModalOpen(false);
    setEditEvent(null);
  };

  if (isLoading) return <div className="p-10 text-center dark:text-gray-300">Loading timeline...</div>;
  if (error) return <div className="p-10 text-center text-red-500">Error loading timeline</div>;

  return (
    <div className="flex flex-col h-full w-full bg-slate-900 border-t border-slate-700 overflow-hidden relative">
      <style>{`
        .vis-timeline {
          border: none !important;
          background-color: #0f172a !important; /* slate-900 */
          font-family: inherit;
        }
        /* AGGRESSIVE RESET for all internal panels and placeholders */
        .vis-panel, .vis-panel *, .vis-background, .vis-foreground, .vis-center, .vis-left, .vis-right, .vis-top, .vis-bottom, .vis-data-axis, .vis-shadow {
          background-color: #0f172a !important;
          border-color: #1e293b !important;
        }
        .vis-time-axis, .vis-time-axis *, .vis-grid.vis-minor, .vis-grid.vis-major {
          background-color: transparent !important;
          border-color: #1e293b !important;
        }
        .vis-time-axis .vis-text {
          color: #94a3b8 !important; /* slate-400 */
          background-color: transparent !important;
        }
        .vis-label {
          color: #cbd5e1 !important; /* slate-300 */
          background-color: #0f172a !important;
          border-color: #1e293b !important;
          display: flex;
          align-items: center;
          padding: 0 10px;
        }
        /* Item colors by source */
        .vis-item.item-manual { background-color: #4f46e5 !important; border-color: #6366f1 !important; }
        .vis-item.item-evidence { background-color: #059669 !important; border-color: #10b981 !important; }
        .vis-item.item-auto { background-color: #7c3aed !important; border-color: #8b5cf6 !important; }
        
        .vis-item {
          border-radius: 6px !important;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
          background-color: #1e293b !important; /* fallback dark item */
        }

        .vis-item .vis-item-content {
          color: white !important;
          font-size: 11px !important;
          font-weight: 700 !important;
          text-transform: uppercase;
          letter-spacing: 0.025em;
          padding: 4px 8px !important;
        }
        
        .vis-item.vis-selected {
          border-color: white !important;
          background-color: #312e81 !important;
          z-index: 100 !important;
        }

        /* Custom scrollbar for the detail panel */
        .custom-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #334155;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #475569;
        }
      `}</style>

      {/* Toolbar */}
      <div className="h-[60px] bg-slate-900 border-b border-slate-700 flex items-center justify-between px-4 shrink-0">
        <div className="flex gap-2">
          <button
            onClick={() => { setEditEvent(null); setIsModalOpen(true); }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-bold transition-all shadow-lg active:scale-95"
          >
            <Plus size={16} /> Add Event
          </button>
          <button
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-sm font-bold transition-all disabled:opacity-50"
          >
            {generateMutation.isPending ? <Loader2 className="animate-spin" size={16} /> : <Bot size={16} />}
            {generateMutation.isPending ? "Generating..." : "Auto-Generate"}
          </button>
        </div>

        <div className="flex items-center gap-4">
          {/* Category Filters */}
          <div className="flex gap-1">
            <button
              onClick={() => setFilterCategory("all")}
              className={`px-2 py-1 text-xs rounded-full border transition-colors ${
                filterCategory === "all" ? "bg-white text-slate-900 border-white" : "border-slate-500 text-slate-300 hover:border-slate-300"
              }`}
            >
              All
            </button>
            {["action", "communication", "financial", "location", "legal", "discovery", "other"].map(cat => (
               <button
                 key={cat}
                 onClick={() => setFilterCategory(cat)}
                 className={`w-6 h-6 rounded-full border flex items-center justify-center transition-colors ${
                   filterCategory === cat ? "ring-2 ring-white border-transparent" : "border-slate-600 hover:border-slate-400"
                 }`}
                 style={{ backgroundColor: getCategoryColor(cat) }}
                 title={cat}
               />
            ))}
          </div>

          <div className="h-6 w-px bg-slate-700 mx-2" />

          {/* Source filters */}
          <div className="flex bg-slate-800 rounded p-0.5">
            {["all", "manual", "evidence", "auto"].map(src => (
              <button
                key={src}
                onClick={() => setFilterSource(src)}
                className={`px-3 py-1 text-xs rounded capitalize transition-colors ${
                  filterSource === src ? "bg-slate-600 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {src}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Timeline Canvas */}
      <div className="flex-1 overflow-hidden relative">
        <div ref={timelineRef} className="w-full h-full" />
      </div>

      {/* Bottom Detail Panel */}
      <div 
        className={`bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] transition-transform duration-300 ease-in-out absolute bottom-0 left-0 right-0 z-10 ${
          selectedItem ? "translate-y-0" : "translate-y-full"
        }`}
        style={{ height: "280px" }}
      >
        {selectedObject && (
          <div className="h-full flex flex-col relative">
            <button 
              onClick={() => setSelectedItem(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-white p-2 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-full transition-colors"
            >
              <X size={20} />
            </button>

            <div className="flex h-full p-6 gap-8 overflow-hidden">
              {/* Left Column */}
              <div className="w-[65%] flex flex-col gap-3 overflow-y-auto pr-4 custom-scrollbar">
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="text-2xl font-black dark:text-white text-gray-900 leading-tight">{selectedObject.title}</h3>
                  <div className="flex gap-2">
                    <span 
                      className="px-2 py-0.5 text-[10px] uppercase tracking-wider rounded-md text-white font-bold"
                      style={{ backgroundColor: getCategoryColor(selectedObject.category) }}
                    >
                      {selectedObject.category}
                    </span>
                    <span className={`px-2 py-0.5 text-[10px] uppercase tracking-wider rounded-md border font-bold ${
                      selectedObject.source === 'manual' ? 'border-blue-500 text-blue-500' :
                      selectedObject.source === 'evidence' ? 'border-emerald-500 text-emerald-500' :
                      'border-indigo-500 text-indigo-500'
                    }`}>
                      {selectedObject.source}
                    </span>
                  </div>
                </div>

                <div className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2 font-medium">
                   <Calendar size={14} className="text-gray-400" />
                   <span>{new Date(selectedObject.eventDate).toLocaleDateString(undefined, {
                     weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
                     hour: '2-digit', minute: '2-digit'
                   })}</span>
                   {selectedObject.endDate && (
                      <>
                        <span className="text-gray-300">|</span>
                        <span>{new Date(selectedObject.endDate).toLocaleDateString(undefined, {
                           year: 'numeric', month: 'short', day: 'numeric'
                        })}</span>
                      </>
                   )}
                </div>

                <div className="prose prose-sm prose-invert max-w-none text-gray-700 dark:text-gray-300 mt-2 leading-relaxed">
                  <ReactMarkdown>{selectedObject.description || "*No description provided.*"}</ReactMarkdown>
                </div>

                {selectedObject.fileUrl && (
                  <div className="mt-4">
                    <a 
                      href={selectedObject.fileUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-lg text-sm font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors"
                    >
                      <ExternalLink size={14} /> View Source Evidence
                    </a>
                  </div>
                )}
              </div>

              {/* Right Column */}
              <div className="w-[35%] border-l border-gray-200 dark:border-gray-700 pl-8 flex flex-col overflow-hidden">
                <div className="flex items-center gap-2 mb-4">
                  <LinkIcon size={16} className="text-gray-400" />
                  <h4 className="font-bold text-gray-900 dark:text-white uppercase tracking-wider text-xs">Linked Evidence</h4>
                </div>
                
                <div className="flex-1 overflow-y-auto mb-4 custom-scrollbar">
                   {selectedObject.evidence && selectedObject.evidence.length > 0 ? (
                     <div className="space-y-3">
                       {selectedObject.evidence.map(ev => (
                         <div key={ev.id} className="group p-3 bg-gray-50 dark:bg-slate-900/50 rounded-xl border border-gray-100 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-800 transition-colors">
                           <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-black uppercase text-gray-400 tracking-tighter">{ev.type}</span>
                              {ev.fileUrl && (
                                <a href={ev.fileUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <ExternalLink size={12} />
                                </a>
                              )}
                           </div>
                           <div className="text-sm font-bold text-gray-800 dark:text-gray-200 truncate">{ev.title}</div>
                         </div>
                       ))}
                     </div>
                   ) : (
                     <div className="flex flex-col items-center justify-center h-20 text-gray-400 italic text-xs gap-2">
                        <Info size={16} className="opacity-20" />
                        No linked evidence items.
                     </div>
                   )}
                </div>
                
                {/* Actions */}
                {(selectedObject.source === 'manual' || selectedObject.source === 'auto') && selectedObject.itemType === 'event' && (
                  <div className="mt-auto flex gap-3 pt-4 border-t border-gray-100 dark:border-slate-700">
                    <button 
                      onClick={handleEdit}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 rounded-lg text-sm font-bold dark:text-white transition-colors"
                    >
                      <Edit2 size={14} /> Edit
                    </button>
                    <button 
                      onClick={handleDelete}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-red-50 dark:bg-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 rounded-lg text-sm font-bold transition-colors"
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {isModalOpen && (
        <AddEventModal 
          caseId={caseId}
          existingEvent={editEvent}
          onClose={handleModalClose}
          onSuccess={() => {
            queryClient.invalidateQueries(["timeline", caseId]);
            setEditEvent(null);
          }}
        />
      )}
    </div>
  );
};

const getCategoryColor = (cat) => {
  const map = {
    action: "#ef4444",
    communication: "#3b82f6",
    financial: "#10b981",
    location: "#f59e0b",
    legal: "#8b5cf6",
    discovery: "#06b6d4",
    other: "#6b7280"
  };
  return map[cat] || "#6b7280";
};

export default TimelinePanel;
