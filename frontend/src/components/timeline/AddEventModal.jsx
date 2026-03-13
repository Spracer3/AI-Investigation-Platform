// c:\Users\AdiGo\OneDrive\Desktop\AugenBlick\frontend\src\components\timeline\AddEventModal.jsx
import React, { useState, useEffect } from "react";
import { getEvidence } from "../../api/evidence";
import { createEvent, updateEvent } from "../../api/timeline";
import { X, Activity, MessageSquare, DollarSign, MapPin, Gavel, Search, HelpCircle, Check, Loader2 } from "lucide-react";

const CATEGORY_CONFIG = {
  action: { icon: Activity, label: "Action", color: "#ef4444" },
  communication: { icon: MessageSquare, label: "Communication", color: "#3b82f6" },
  financial: { icon: DollarSign, label: "Financial", color: "#10b981" },
  location: { icon: MapPin, label: "Location", color: "#f59e0b" },
  legal: { icon: Gavel, label: "Legal", color: "#8b5cf6" },
  discovery: { icon: Search, label: "Discovery", color: "#06b6d4" },
  other: { icon: HelpCircle, label: "Other", color: "#6b7280" }
};

const AddEventModal = ({ caseId, existingEvent, onClose, onSuccess }) => {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category: "other",
    eventDate: "",
    endDate: "",
    evidenceIds: []
  });

  const [evidenceList, setEvidenceList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Load evidence for linking
    const fetchEvidence = async () => {
      try {
        const data = await getEvidence(caseId, { limit: 1000 }); // Fetch all simple list if possible
        setEvidenceList(data.data || []); // Assuming response structure { data: [...] } from backend
      } catch (err) {
        console.error("Failed to load evidence for linking:", err);
      }
    };
    fetchEvidence();

    if (existingEvent) {
      setFormData({
        title: existingEvent.title || "",
        description: existingEvent.description || "",
        category: existingEvent.category || "other",
        // Format dates for datetime-local input: YYYY-MM-DDTHH:mm
        eventDate: existingEvent.eventDate ? new Date(existingEvent.eventDate).toISOString().slice(0, 16) : "",
        endDate: existingEvent.endDate ? new Date(existingEvent.endDate).toISOString().slice(0, 16) : "",
        evidenceIds: existingEvent.evidenceIds || []
      });
    }
  }, [caseId, existingEvent]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleEvidenceToggle = (evidenceId) => {
    setFormData(prev => {
      const current = prev.evidenceIds;
      if (current.includes(evidenceId)) {
        return { ...prev, evidenceIds: current.filter(id => id !== evidenceId) };
      } else {
        return { ...prev, evidenceIds: [...current, evidenceId] };
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (existingEvent) {
        await updateEvent(caseId, existingEvent.id, formData);
      } else {
        await createEvent(caseId, formData);
      }
      onSuccess();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save event");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-800 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-slate-700">
          <h2 className="text-xl font-black dark:text-white text-gray-900 uppercase tracking-tight">
            {existingEvent ? "Edit Timeline Event" : "Create New Event"}
          </h2>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-700 rounded-full transition-all">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Title *</label>
            <input
              type="text"
              name="title"
              value={formData.title}
              onChange={handleChange}
              required
              className="w-full p-2 border rounded dark:bg-slate-700 dark:border-slate-600 dark:text-white"
              placeholder="Event title..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Date *</label>
              <input
                type="datetime-local"
                name="eventDate"
                value={formData.eventDate}
                onChange={handleChange}
                required
                className="w-full p-2 border rounded dark:bg-slate-700 dark:border-slate-600 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">End Date (Optional)</label>
              <input
                type="datetime-local"
                name="endDate"
                value={formData.endDate}
                onChange={handleChange}
                className="w-full p-2 border rounded dark:bg-slate-700 dark:border-slate-600 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase text-gray-400 tracking-wider mb-2">Category</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(CATEGORY_CONFIG).map(([key, config]) => {
                const Icon = config.icon;
                const isSelected = formData.category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, category: key }))}
                    className={`flex items-center gap-2 p-3 rounded-xl border text-sm font-bold transition-all ${
                      isSelected 
                        ? "bg-slate-100 border-indigo-400 dark:bg-slate-700 dark:border-indigo-500 ring-2 ring-indigo-500/20" 
                        : "border-gray-100 hover:bg-gray-50 dark:border-slate-700 dark:hover:bg-slate-750"
                    }`}
                  >
                    <Icon size={16} style={{ color: config.color }} />
                    <span className="dark:text-gray-200">{config.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows="3"
              className="w-full p-2 border rounded dark:bg-slate-700 dark:border-slate-600 dark:text-white"
              placeholder="Details about this event..."
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase text-gray-400 tracking-wider mb-2">Link Evidence</label>
            <div className="max-h-56 overflow-y-auto border border-gray-100 dark:border-slate-700 rounded-xl p-3 space-y-2 bg-gray-50 dark:bg-slate-900/50 custom-scrollbar">
              {evidenceList.length === 0 ? (
                <p className="text-gray-400 text-xs italic p-4 text-center">No evidence available for this case.</p>
              ) : (
                evidenceList.map(ev => {
                  const isChecked = formData.evidenceIds.includes(ev._id);
                  return (
                    <label 
                      key={ev._id} 
                      className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all border ${
                        isChecked 
                          ? 'bg-white dark:bg-slate-800 border-indigo-200 dark:border-indigo-900 shadow-sm' 
                          : 'bg-transparent border-transparent hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded flex items-center justify-center border transition-all ${
                        isChecked ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300 dark:border-slate-600'
                      }`}>
                        {isChecked && <Check size={14} className="text-white" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-gray-800 dark:text-gray-200 truncate">{ev.title}</div>
                        <div className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{ev.type}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleEvidenceToggle(ev._id)}
                        className="hidden"
                      />
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-100 dark:border-slate-700 flex justify-end gap-3 bg-gray-50/50 dark:bg-slate-900/50">
          <button
            onClick={onClose}
            className="px-6 py-2.5 text-sm font-bold text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-white transition-colors"
            disabled={loading}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="px-8 py-2.5 text-sm font-black text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-lg shadow-indigo-500/20 transition-all active:scale-95 disabled:opacity-50"
            disabled={loading}
          >
            {loading ? <Loader2 className="animate-spin" size={20} /> : (existingEvent ? "Update Event" : "Create Event")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddEventModal;
