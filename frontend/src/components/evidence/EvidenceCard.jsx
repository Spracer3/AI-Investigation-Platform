import {
  FileText,
  Image,
  Link as LinkIcon,
  StickyNote,
  Film,
  Trash2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

const EVIDENCE_TYPE_ICONS = {
  document: FileText,
  image: Image,
  link: LinkIcon,
  note: StickyNote,
  media: Film,
};

const EVIDENCE_TYPE_COLORS = {
  document: "bg-blue-100 text-blue-700",
  image: "bg-purple-100 text-purple-700",
  link: "bg-green-100 text-green-700",
  note: "bg-yellow-100 text-yellow-700",
  media: "bg-red-100 text-red-700",
};

export default function EvidenceCard({
  evidence,
  onSelect,
  onDelete,
  isSelected = false,
  isDeleting = false,
}) {
  const TypeIcon = EVIDENCE_TYPE_ICONS[evidence.type] || FileText;
  const typeColor = EVIDENCE_TYPE_COLORS[evidence.type] || "bg-gray-100 text-gray-700";

  const handleDelete = (e) => {
    e.stopPropagation();
    if (confirm("Delete this evidence?")) {
      onDelete(evidence._id);
    }
  };

  const cloudinaryThumb =
    evidence.type === "image" && evidence.fileUrl && evidence.fileUrl.includes("/image/upload/")
      ? evidence.fileUrl.replace("/upload/", "/upload/w_80,h_80,c_fill/")
      : null;

  return (
    <div
      onClick={() => onSelect(evidence._id)}
      className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
        isSelected
          ? "border-blue-500 bg-blue-50"
          : "border-gray-200 bg-white hover:border-gray-300"
      }`}
    >
      <div className="flex gap-3">
        {cloudinaryThumb ? (
          <img
            src={cloudinaryThumb}
            alt={evidence.title}
            className="w-10 h-10 rounded object-cover flex-shrink-0"
          />
        ) : (
          <div className={`p-2 rounded ${typeColor} flex-shrink-0`}>
            <TypeIcon size={20} />
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-gray-900 line-clamp-2">
              {evidence.title}
            </h3>
            <button
              onClick={handleDelete}
              disabled={isDeleting}
              className="p-1 text-gray-400 hover:text-red-600 transition-colors flex-shrink-0 disabled:opacity-50"
              title="Delete evidence"
            >
              <Trash2 size={16} />
            </button>
          </div>

          {evidence.description && (
            <p className="text-sm text-gray-600 line-clamp-2 mt-1">
              {evidence.description}
            </p>
          )}

          <div className="mt-2 flex flex-wrap gap-1">
            {evidence.tags?.map((tag) => (
              <span
                key={tag}
                className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded"
              >
                {tag}
              </span>
            ))}
          </div>

          <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
            <div className="flex gap-2">
              {evidence.source && (
                <span className="font-medium">{evidence.source}</span>
              )}
            </div>
            <span>
              {formatDistanceToNow(new Date(evidence.createdAt), {
                addSuffix: true,
              })}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
