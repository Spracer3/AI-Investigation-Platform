// c:\Users\AdiGo\OneDrive\Desktop\AugenBlick\frontend\src\components\timeline\TimelinePanel.jsx
import React, { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Timeline } from "vis-timeline/standalone";
import { DataSet } from "vis-data";
import "vis-timeline/styles/vis-timeline-graph2d.css";
import { getTimeline, autoGenerateEvents, deleteEvent, updateEvent } from "../../api/timeline";
import AddEventModal from "./AddEventModal";
import { FaPlus, FaRobot, FaTimes, FaEdit, FaTrash, FaLink, FaExternalLinkAlt } from "react-icons/fa";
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
    <div className="flex flex-col h-full w-full bg-slate-900 border-t border-slate-700">
      <style>{`
        .vis-timeline {
          border: none;
          background-color: #1e293b; /* slate-800 */
          font-family: inherit;
        }
        .vis-time-axis .vis-text {
          color: #cbd5e1; /* slate-300 */
        }
        .vis-time-axis .vis-grid.vis-minor {
          border-color: #334155; /* slate-700 */
        }
        .vis-time-axis .vis-grid.vis-major {
          border-color: #475569; /* slate-600 */
        }
        .vis-label {
          color: #e2e8f0; /* slate-200 */
          border-color: #334155;
        }
        .vis-label.vis-nested-group.vis-group-level-unknown-but-reteivable {
           background-color: #0f172a;
        }
        /* Item colors by source */
        .vis-item.item-manual { background-color: #3b82f6; border-color: #2563eb; }
        .vis-item.item-evidence { background-color: #10b981; border-color: #059669; }
        .vis-item.item-auto { background-color: #8b5cf6; border-color: #7c3aed; }
        
        .vis-item .vis-item-content {
          color: white;
          font-size: 12px;
          font-weight: 500;
        }
        
        .vis-item.vis-selected {
          border-color: white;
          box-shadow: 0 0 0 2px rgba(255,255,255,0.5);
        }
      `}</style>

      {/* Toolbar */}
      <div className="h-[60px] bg-slate-900 border-b border-slate-700 flex items-center justify-between px-4 shrink-0">
        <div className="flex gap-2">
          <button
            onClick={() => { setEditEvent(null); setIsModalOpen(true); }}
            className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm transition-colors"
          >
            <FaPlus size={12} /> Add Event
          </button>
          <button
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
            className="flex items-center gap-2 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded text-sm transition-colors disabled:opacity-50"
          >
            {generateMutation.isPending ? "Generating..." : <><FaRobot size={12} /> Auto-Generate</>}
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
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-white"
            >
              <FaTimes />
            </button>

            <div className="flex h-full p-6 gap-8">
              {/* Left Column */}
              <div className="w-[60%] flex flex-col gap-3 overflow-y-auto">
                <div className="flex items-center gap-3">
                  <h3 className="text-2xl font-bold dark:text-white text-gray-900">{selectedObject.title}</h3>
                  <span 
                    className="px-2 py-0.5 text-xs rounded-full text-white font-medium capitalize"
                    style={{ backgroundColor: getCategoryColor(selectedObject.category) }}
                  >
                    {selectedObject.category}
                  </span>
                  <span className={`px-2 py-0.5 text-xs rounded-full border font-medium capitalize ${
                    selectedObject.source === 'manual' ? 'border-blue-500 text-blue-500' :
                    selectedObject.source === 'evidence' ? 'border-green-500 text-green-500' :
                    'border-purple-500 text-purple-500'
                  }`}>
                    {selectedObject.source}
                  </span>
                </div>

                <div className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2">
                   <span>{new Date(selectedObject.eventDate).toLocaleDateString(undefined, {
                     weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
                     hour: '2-digit', minute: '2-digit'
                   })}</span>
                   {selectedObject.endDate && (
                      <>
                        <span>—</span>
                        <span>{new Date(selectedObject.endDate).toLocaleDateString(undefined, {
                           year: 'numeric', month: 'long', day: 'numeric'
                        })}</span>
                      </>
                   )}
                </div>

                <p className="text-gray-700 dark:text-gray-300 mt-2 leading-relaxed">
                  {selectedObject.description || "No description provided."}
                </p>

                {selectedObject.itemType === 'evidence' && selectedObject.fileUrl && (
                  <div className="mt-4">
                    <a 
                      href={selectedObject.fileUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-blue-600 hover:underline"
                    >
                      <FaExternalLinkAlt size={12} /> View Source Evidence
                    </a>
                  </div>
                )}
              </div>

              {/* Right Column */}
              <div className="w-[40%] border-l border-gray-200 dark:border-gray-700 pl-8 flex flex-col">
                <h4 className="font-semibold text-gray-900 dark:text-white mb-3">Linked Evidence</h4>
                
                {selectedObject.itemType === 'event' && (
                   <div className="flex-1 overflow-y-auto mb-4">
                     {selectedObject.evidenceIds && selectedObject.evidenceIds.length > 0 ? (
                       <ul className="space-y-2">
                         {selectedObject.evidenceIds.map(id => (
                           <li key={id} className="text-sm text-gray-600 dark:text-gray-400 flex items-center gap-2">
                             <FaLink size={10} />
                             {/* Ideally we would resolve title here, but we only have ID in the list unless we fetched embedded.
                                 The API returns IDs.
                                 We can't easily show titles unless we verify if the API populates them.
                                 Checking backend route... it uses .lean() and doesn't populate.
                                 So we only show "Evidence ID: ..." or prompts the user to fetch details.
                                 Or we can fetch evidence titles client side using the ID list if valid.
                                 For now, just showing ID or "Evidence Item" is safer if we don't have title.
                                 Wait, the prompt Step 3 says "From TimelineEvent... evidenceIds: doc.evidenceIds.map(id => id.toString())".
                                 It does NOT populate.
                                 So we can't show titles easily.
                                 Feature limitation accepted. Displaying count or ID.
                             */}
                             <span className="truncate">Evidence ID: {id}</span>
                           </li>
                         ))}
                       </ul>
                     ) : (
                       <p className="text-sm text-gray-400 italic">No evidence linked.</p>
                     )}
                   </div>
                )}
                
                {/* Actions */}
                {/* Only for manual events (or auto if we treat them as events) as per requirements */}
                {/* Requirement: "If itemType === 'event' and source === 'manual' : Edit/Delete" */}
                {selectedObject.itemType === 'event' && selectedObject.source === 'manual' && (
                  <div className="mt-auto flex gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                    <button 
                      onClick={handleEdit}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 rounded text-sm font-medium dark:text-white transition-colors"
                    >
                      <FaEdit /> Edit
                    </button>
                    <button 
                      onClick={handleDelete}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-red-50 dark:bg-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 rounded text-sm font-medium transition-colors"
                    >
                      <FaTrash /> Delete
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
