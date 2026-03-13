import {
  FileText,
  Image,
  Link as LinkIcon,
  StickyNote,
  Film,
  Trash2,
  Download,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import ReactMarkdown from "react-markdown";

const EVIDENCE_TYPE_ICONS = {
  document: FileText,
  image: Image,
  link: LinkIcon,
  note: StickyNote,
  media: Film,
};

const EVIDENCE_TYPE_NAMES = {
  document: "Document",
  image: "Image",
  link: "Link",
  note: "Note",
  media: "Media",
};

export default function EvidenceDetail({
  evidence,
  onClose,
  onDelete,
  isDeleting = false,
  caseUserRole,
}) {
  if (!evidence) {
    return (
      <div className="hidden md:flex flex-col items-center justify-center h-full bg-gray-50 text-gray-500">
        <p>Select evidence to view details</p>
      </div>
    );
  }

  const TypeIcon = EVIDENCE_TYPE_ICONS[evidence.type] || FileText;
  const isPreviewable = evidence.fileUrl && (
    evidence.fileType?.startsWith("image/") ||
    evidence.fileType === "application/pdf" ||
    evidence.fileType?.startsWith("video/")
  );
  const canDelete =
    caseUserRole === "owner" || evidence.addedBy === evidence.currentUserId;

  return (
    <div className="flex flex-col h-full bg-white border-l border-gray-200">
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-2">
          <TypeIcon size={24} className="text-gray-600" />
          <h2 className="text-lg font-semibold text-gray-900">
            {EVIDENCE_TYPE_NAMES[evidence.type]}
          </h2>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-gray-400 hover:text-gray-600 md:hidden"
        >
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div>
          <h3 className="font-semibold text-gray-900 mb-1">Title</h3>
          <p className="text-gray-700 break-words">{evidence.title}</p>
        </div>

        {evidence.description && (
          <div>
            <h3 className="font-semibold text-gray-900 mb-1">Description</h3>
            <p className="text-gray-600 text-sm whitespace-pre-wrap break-words">
              {evidence.description}
            </p>
          </div>
        )}

        {evidence.aiAnalysis && (
          <div>
            <h3 className="font-semibold text-gray-900 mb-1">AI Document Analysis</h3>
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
              <ReactMarkdown className="prose prose-sm max-w-none text-gray-700">
                {evidence.aiAnalysis}
              </ReactMarkdown>
            </div>
          </div>
        )}

        {evidence.source && (
          <div>
            <h3 className="font-semibold text-gray-900 mb-1">Source</h3>
            <p className="text-gray-600 text-sm">{evidence.source}</p>
          </div>
        )}

        {evidence.discoveredAt && (
          <div>
            <h3 className="font-semibold text-gray-900 mb-1">
              Discovered Date
            </h3>
            <p className="text-gray-600 text-sm">
              {new Date(evidence.discoveredAt).toLocaleDateString()}
            </p>
          </div>
        )}

        {evidence.tags && evidence.tags.length > 0 && (
          <div>
            <h3 className="font-semibold text-gray-900 mb-2">Tags</h3>
            <div className="flex flex-wrap gap-2">
              {evidence.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 bg-blue-100 text-blue-700 text-sm rounded-full"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {evidence.fileUrl && (
          <div>
            <h3 className="font-semibold text-gray-900 mb-2">File</h3>
            <div className="space-y-2">
              <p className="text-sm text-gray-600">{evidence.fileName}</p>
              <p className="text-xs text-gray-500">
                Size: {(evidence.fileSize / 1024 / 1024).toFixed(2)}MB
              </p>

              {evidence.fileType?.startsWith("image/") ? (
                <div className="mt-3 rounded border border-gray-200 bg-gray-50 p-2">
                  <img
                    src={evidence.fileUrl}
                    alt={evidence.fileName}
                    className="max-w-full h-auto max-h-64 rounded"
                  />
                </div>
              ) : evidence.fileType?.startsWith("video/") ? (
                <div className="mt-3 rounded border border-gray-200 bg-gray-50 p-2">
                  <video
                    controls
                    src={evidence.fileUrl}
                    className="w-full max-h-64 rounded"
                  />
                </div>
              ) : null}

              <a
                href={evidence.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 bg-blue-50 text-blue-600 text-sm rounded hover:bg-blue-100 transition-colors break-all"
              >
                <Download size={14} />
                Download File
              </a>
            </div>
          </div>
        )}

        <div className="text-xs text-gray-500 pt-4 border-t">
          <p>
            Added{" "}
            {formatDistanceToNow(new Date(evidence.createdAt), {
              addSuffix: true,
            })}
          </p>
        </div>
      </div>

      {canDelete && (
        <div className="p-4 border-t">
          <button
            onClick={() => {
              if (confirm("Delete this evidence? This action cannot be undone.")) {
                onDelete(evidence._id);
              }
            }}
            disabled={isDeleting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded hover:bg-red-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 size={16} />
            Delete Evidence
          </button>
        </div>
      )}
    </div>
  );
}
