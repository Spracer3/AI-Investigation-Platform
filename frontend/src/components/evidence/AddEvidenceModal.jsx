import { useState, useRef } from "react";
import { X, Upload, Loader } from "lucide-react";
import CreatableSelect from "react-select/creatable";
import { createEvidence, updateEvidence } from "../../api/evidence";
import { toast } from "react-toastify";

const EVIDENCE_TYPES = [
  { value: "document", label: "📄 Document" },
  { value: "image", label: "🖼️ Image" },
  { value: "link", label: "🔗 Link" },
  { value: "note", label: "📝 Note" },
  { value: "media", label: "🎬 Media" },
];

const ACCEPTED_TYPES = {
  document: "application/pdf,text/csv,text/plain,.docx",
  image: "image/jpeg,image/png,image/webp,image/gif",
  media: "video/mp4,video/quicktime,audio/mpeg",
};

const FILE_TYPES = ["document", "image", "media"];

export default function AddEvidenceModal({
  isOpen,
  onClose,
  onSuccess,
  existingTags = [],
  discoveredDateDefault,
  caseId,
}) {
  const [type, setType] = useState("document");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState("");
  const [tags, setTags] = useState([]);
  const [discoveredAt, setDiscoveredAt] = useState(discoveredDateDefault || "");
  const [file, setFile] = useState(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  const resetForm = () => {
    setType("document");
    setTitle("");
    setDescription("");
    setSource("");
    setTags([]);
    setDiscoveredAt(discoveredDateDefault || "");
    setFile(null);
    setLinkUrl("");
    setUploadProgress(0);
    setError(null);
  };

  const handleTypeChange = (e) => {
    setType(e.target.value);
    setFile(null);
    setError(null);
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > 50 * 1024 * 1024) {
      setError("File exceeds the 50MB limit");
      return;
    }
    setError(null);
    setFile(selected);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) handleFileChange({ target: { files: [dropped] } });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    if (FILE_TYPES.includes(type) && !file) {
      setError("Please select a file to upload");
      return;
    }

    if (type === "link" && !linkUrl.trim()) {
      setError("URL is required for link evidence");
      return;
    }

    try {
      setIsSubmitting(true);
      setUploadProgress(0);

      let data;

      if (FILE_TYPES.includes(type) && file) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("type", type);
        formData.append("title", title.trim());
        formData.append("description", description.trim());
        formData.append("source", source.trim());
        formData.append("discoveredAt", discoveredAt);
        tags.forEach((tag) => formData.append("tags", tag));
        data = formData;
      } else {
        data = {
          type,
          title: title.trim(),
          description: description.trim(),
          source: source.trim(),
          discoveredAt,
          tags,
          ...(type === "link" ? { fileUrl: linkUrl.trim() } : {}),
        };
      }

      const createdEvidence = await createEvidence(caseId, data, (e) => {
        setUploadProgress(Math.round((e.loaded * 100) / e.total));
      });
      
      resetForm();
      onSuccess?.(createdEvidence);
      onClose();
      
      // Async background AI processing if a file is present
      if (FILE_TYPES.includes(type) && file) {
          toast.info("Document uploaded. AI Analysis is running in the background.", { autoClose: 5000 });
          try {
              const aiFormData = new FormData();
              aiFormData.append("file", file);
              aiFormData.append("case_id", caseId);
              aiFormData.append("type", type);
              aiFormData.append("title", title.trim());
              aiFormData.append("description", description.trim());
              aiFormData.append("source", source.trim());
              aiFormData.append("discoveredAt", discoveredAt || "");
              
              fetch("http://localhost:8000/document-processing", {
                  method: "POST",
                  body: aiFormData
              })
              .then(async (res) => {
                  if (!res.ok) {
                    throw new Error(`HTTP Error: ${res.status}`);
                  }
                  console.log("Got response from /document-processing", res.status);
                  const resultData = await res.json();
                  console.log("document-processing JSON:", resultData);
                  const aiAnalysis = resultData.analysis;
                  
                  if (aiAnalysis) {
                      console.log("Updating evidence with AI analysis...", aiAnalysis.substring(0, 50));
                      await updateEvidence(createdEvidence._id, { aiAnalysis });
                      console.log("Successfully updated evidence in the DB");
                      toast.success("AI Analysis complete!");
                      onSuccess?.(createdEvidence, true); // refresh to show analysis
                  } else {
                      console.warn("No aiAnalysis found in result data.");
                  }
              })
              .catch(err => {
                  console.error("document-processing fetch or update error:", err);
                  toast.error("Failed to analyze the document. The document was still uploaded successfully.");
              });
          } catch (e) {
              console.error("Failed to initiate background AI processing", e);
          }
      }

    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        "Failed to add evidence";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const tagOptions = existingTags.map((tag) => ({ value: tag, label: tag }));

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-auto">
        <div className="flex items-center justify-between p-6 border-b sticky top-0 bg-white">
          <h2 className="text-xl font-semibold text-gray-900">Add Evidence</h2>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Type Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Evidence Type *
            </label>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              {EVIDENCE_TYPES.map((t) => (
                <label
                  key={t.value}
                  className={`flex items-center justify-center p-3 rounded border-2 cursor-pointer transition-all ${
                    type === t.value
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="type"
                    value={t.value}
                    checked={type === t.value}
                    onChange={handleTypeChange}
                    className="sr-only"
                  />
                  <span className="text-sm font-medium">{t.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Witness Interview Notes"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {type === "note" ? "Note Content *" : "Description"}
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                type === "note"
                  ? "Write your note here..."
                  : "Add relevant details about this evidence..."
              }
              rows={type === "note" ? 6 : 3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              required={type === "note"}
            />
          </div>

          {/* Source */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Source
            </label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="e.g., Interview Witness A, Security Footage"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Discovered Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Discovered Date
            </label>
            <input
              type="date"
              value={discoveredAt}
              onChange={(e) => setDiscoveredAt(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Tags */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tags
            </label>
            <CreatableSelect
              isMulti
              isClearable
              options={tagOptions}
              value={tags.map((tag) => ({ value: tag, label: tag }))}
              onChange={(selected) =>
                setTags(selected ? selected.map((s) => s.value) : [])
              }
              placeholder="Add tags or create new ones..."
              formatCreateLabel={(v) => `Create tag: "${v}"`}
              styles={{
                control: (base) => ({
                  ...base,
                  borderColor: "#d1d5db",
                  "&:hover": { borderColor: "#d1d5db" },
                  "&:focus-within": {
                    outline: "none",
                    borderColor: "#3b82f6",
                    boxShadow: "0 0 0 3px rgba(59, 130, 246, 0.1)",
                  },
                }),
              }}
            />
          </div>

          {/* Link URL */}
          {type === "link" && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                URL *
              </label>
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
          )}

          {/* File Upload */}
          {FILE_TYPES.includes(type) && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Upload File *
              </label>
              <div
                onDrop={handleDrop}
                onDragOver={(e) => e.preventDefault()}
                onClick={() => !isSubmitting && fileInputRef.current?.click()}
                className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-blue-500 hover:bg-blue-50 transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_TYPES[type]}
                  onChange={handleFileChange}
                  className="hidden"
                  disabled={isSubmitting}
                />
                <Upload className="mx-auto text-gray-400 mb-2" size={24} />
                {file ? (
                  <div>
                    <p className="text-sm font-medium text-gray-800">{file.name}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm text-gray-600">
                      Drag and drop your file or click to select
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Max file size: 50MB</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Upload Progress */}
          {isSubmitting && FILE_TYPES.includes(type) && (
            <div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-blue-500 h-2 rounded-full transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-sm text-gray-600 mt-1">
                Uploading... {uploadProgress}%
              </p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded text-sm">
              {error}
            </div>
          )}

          {/* Buttons */}
          <div className="flex gap-2 pt-4 border-t">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader size={16} className="animate-spin" />
                  {FILE_TYPES.includes(type) ? "Uploading..." : "Adding..."}
                </>
              ) : (
                "Add Evidence"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
