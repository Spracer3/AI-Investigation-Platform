// c:\Users\AdiGo\OneDrive\Desktop\AugenBlick\frontend\src\components\timeline\AddEventModal.jsx
import React, { useState, useEffect } from "react";
import { getEvidence } from "../../api/evidence";
import { createEvent, updateEvent } from "../../api/timeline";
import { FaTimes, FaRunning, FaComment, FaMoneyBillWave, FaMapMarkerAlt, FaGavel, FaSearch, FaQuestion } from "react-icons/fa";

const CATEGORY_CONFIG = {
  action: { icon: FaRunning, label: "Action", color: "#ef4444" },
  communication: { icon: FaComment, label: "Communication", color: "#3b82f6" },
  financial: { icon: FaMoneyBillWave, label: "Financial", color: "#10b981" },
  location: { icon: FaMapMarkerAlt, label: "Location", color: "#f59e0b" },
  legal: { icon: FaGavel, label: "Legal", color: "#8b5cf6" },
  discovery: { icon: FaSearch, label: "Discovery", color: "#06b6d4" },
  other: { icon: FaQuestion, label: "Other", color: "#6b7280" }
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
        <div className="flex justify-between items-center p-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-xl font-bold dark:text-white">
            {existingEvent ? "Edit Timeline Event" : "Add Timeline Event"}
          </h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-white">
            <FaTimes />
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
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Category</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(CATEGORY_CONFIG).map(([key, config]) => {
                const Icon = config.icon;
                const isSelected = formData.category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, category: key }))}
                    className={`flex items-center gap-2 p-2 rounded border text-sm transition-colors ${
                      isSelected 
                        ? "bg-slate-100 border-slate-400 dark:bg-slate-600 dark:border-slate-400 ring-1 ring-slate-400" 
                        : "border-gray-200 hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-slate-700"
                    }`}
                  >
                    <Icon style={{ color: config.color }} />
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
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Link Evidence</label>
            <div className="max-h-40 overflow-y-auto border rounded dark:border-slate-600 p-2 space-y-1 bg-gray-50 dark:bg-slate-900/50">
              {evidenceList.length === 0 ? (
                <p className="text-gray-500 text-sm italic p-2">No evidence found in this case.</p>
              ) : (
                evidenceList.map(ev => (
                  <label key={ev._id} className="flex items-center gap-2 p-1 hover:bg-gray-100 dark:hover:bg-slate-700 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.evidenceIds.includes(ev._id)}
                      onChange={() => handleEvidenceToggle(ev._id)}
                      className="rounded dark:bg-slate-600 border-gray-300 dark:border-gray-500"
                    />
                    <span className="text-sm dark:text-gray-300 truncate">{ev.title}</span>
                    <span className="text-xs text-gray-400 ml-auto capitalize">{ev.type}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded dark:bg-slate-700 dark:text-gray-300 dark:hover:bg-slate-600"
            disabled={loading}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            className="px-4 py-2 text-white bg-blue-600 hover:bg-blue-700 rounded disabled:opacity-50"
            disabled={loading}
          >
            {loading ? "Saving..." : "Save Event"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddEventModal;
