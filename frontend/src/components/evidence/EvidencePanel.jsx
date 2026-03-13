import { useState, useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Plus,
  Filter,
  Loader,
  AlertCircle,
} from "lucide-react";
import EvidenceList from "./EvidenceList";
import EvidenceDetail from "./EvidenceDetail";
import AddEvidenceModal from "./AddEvidenceModal";
import {
  getEvidence,
  getEvidenceTags,
  deleteEvidence,
} from "../../api/evidence";
import { useLiveEvidence } from "../../hooks/useLiveEvidence";


const EVIDENCE_TYPES = [
  { value: "all", label: "All Types" },
  { value: "document", label: "Document" },
  { value: "image", label: "Image" },
  { value: "link", label: "Link" },
  { value: "note", label: "Note" },
  { value: "media", label: "Media" },
];

export default function EvidencePanel({
  caseId,
  caseUserRole,
  currentUserId,
}) {
  const [selectedEvidenceId, setSelectedEvidenceId] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedTags, setSelectedTags] = useState([]);
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  // Enable live updates
  useLiveEvidence(caseId);

  // Debounced search
  const debouncedSearch = useMemo(() => {
    let timeout;
    return (value) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        setSearchQuery(value);
        setPage(1);
      }, 300);
    };
  }, []);

  // Fetch evidence
  const {
    data: evidenceData,
    isLoading: isEvidenceLoading,
    error: evidenceError,
  } = useQuery({
    queryKey: ["evidence", caseId, selectedType, selectedTags, searchQuery, page],
    queryFn: () =>
      getEvidence(caseId, {
        type: selectedType,
        tags: selectedTags,
        search: searchQuery,
        page,
        limit: 20,
      }),
    enabled: !!caseId,
  });

  // Fetch tags
  const { data: availableTags = [] } = useQuery({
    queryKey: ["evidenceTags", caseId],
    queryFn: () => getEvidenceTags(caseId),
    enabled: !!caseId,
  });

  // Delete evidence mutation
  const deleteMutation = useMutation({
    mutationFn: async (evidenceId) => {
      return deleteEvidence(evidenceId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evidence", caseId] });
      queryClient.invalidateQueries({ queryKey: ["evidenceTags", caseId] });
      setSelectedEvidenceId(null);
    },
  });

  const handleDeleteEvidence = useCallback(
    (evidenceId) => {
      deleteMutation.mutate(evidenceId);
    },
    [deleteMutation]
  );

  const selectedEvidence = evidenceData?.data?.find(
    (e) => e._id === selectedEvidenceId
  );

  const canAddEvidence = ["owner", "editor"].includes(caseUserRole);

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Evidence</h2>
          {canAddEvidence && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm"
            >
              <Plus size={16} />
              Add Evidence
            </button>
          )}
        </div>

        {/* Search */}
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
          />
          <input
            type="text"
            placeholder="Search evidence..."
            onChange={(e) => debouncedSearch(e.target.value)}
            className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          />
        </div>

        {/* Filters */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Filter size={14} />
            <span>Filter</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {EVIDENCE_TYPES.map((type) => (
              <button
                key={type.value}
                onClick={() => {
                  setSelectedType(type.value);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                  selectedType === type.value
                    ? "bg-blue-600 text-white"
                    : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                }`}
              >
                {type.label}
              </button>
            ))}
          </div>

          {/* Tag Filter */}
          {availableTags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {availableTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => {
                    setSelectedTags((prev) =>
                      prev.includes(tag)
                        ? prev.filter((t) => t !== tag)
                        : [...prev, tag]
                    );
                    setPage(1);
                  }}
                  className={`px-2 py-1 rounded text-xs transition-colors ${
                    selectedTags.includes(tag)
                      ? "bg-purple-600 text-white"
                      : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Evidence List */}
        <div className="md:w-1/3 lg:w-2/5 border-r overflow-y-auto p-4">
          {evidenceError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded text-sm flex items-center gap-2">
              <AlertCircle size={16} />
              Failed to load evidence
            </div>
          )}

          <EvidenceList
            evidence={evidenceData?.data}
            isLoading={isEvidenceLoading}
            onSelectEvidence={setSelectedEvidenceId}
            onDeleteEvidence={handleDeleteEvidence}
            selectedId={selectedEvidenceId}
            deletingId={deleteMutation.isPending ? deleteMutation.variables : null}
          />

          {/* Pagination */}
          {evidenceData && evidenceData.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span>
                Page {page} of {evidenceData.totalPages}
              </span>
              <button
                onClick={() =>
                  setPage((p) => Math.min(evidenceData.totalPages, p + 1))
                }
                disabled={page === evidenceData.totalPages}
                className="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          )}
        </div>

        {/* Evidence Detail */}
        <div className="hidden md:flex md:w-2/3 lg:w-3/5 flex-col">
          <EvidenceDetail
            evidence={
              selectedEvidence && {
                ...selectedEvidence,
                currentUserId,
              }
            }
            onClose={() => setSelectedEvidenceId(null)}
            onDelete={handleDeleteEvidence}
            isDeleting={deleteMutation.isPending}
            caseUserRole={caseUserRole}
          />
        </div>
      </div>

      {/* Add Evidence Modal */}
      <AddEvidenceModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSuccess={(createdEvidence, forceRefresh) => {
          if (forceRefresh) {
            queryClient.invalidateQueries({ queryKey: ["evidence", caseId] });
            return;
          }
          queryClient.invalidateQueries({ queryKey: ["evidence", caseId] });
          queryClient.invalidateQueries({ queryKey: ["evidenceTags", caseId] });
          if (createdEvidence && createdEvidence._id) {
            setSelectedEvidenceId(createdEvidence._id);
          }
        }}
        existingTags={availableTags}
        caseId={caseId}
      />
    </div>
  );
}
