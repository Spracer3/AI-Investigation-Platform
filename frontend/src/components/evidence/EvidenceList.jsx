import EvidenceCard from "./EvidenceCard";
import { Loader } from "lucide-react";

export default function EvidenceList({
  evidence,
  isLoading,
  onSelectEvidence,
  onDeleteEvidence,
  selectedId,
  deletingId,
}) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader className="animate-spin" size={32} />
      </div>
    );
  }

  if (!evidence || evidence.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-gray-500 text-center">
          No evidence found. Start adding evidence to this case.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {evidence.map((item) => (
        <EvidenceCard
          key={item._id}
          evidence={item}
          onSelect={onSelectEvidence}
          onDelete={onDeleteEvidence}
          isSelected={selectedId === item._id}
          isDeleting={deletingId === item._id}
        />
      ))}
    </div>
  );
}
