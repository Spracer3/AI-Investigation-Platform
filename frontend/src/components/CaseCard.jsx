import React from "react";
import { Link } from "react-router-dom";
import { Users, Calendar } from "lucide-react";

const CaseCard = ({ caseData }) => {
  const getStatusColor = (status) => {
    switch (status) {
      case "active":
        return "bg-green-100 text-green-800";
      case "closed":
        return "bg-blue-100 text-blue-800";
      case "archived":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusLabel = (status) => {
    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const getMemberAvatars = (members) => {
    return members.slice(0, 3).map((member) => (
      <div
        key={member.uid}
        className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white text-xs font-semibold -ml-2 first:ml-0 border-2 border-white"
        title={member.displayName || member.email}
      >
        {(member.displayName || member.email)
          .split(" ")
          .map((n) => n[0])
          .join("")
          .toUpperCase()
          .slice(0, 2)}
      </div>
    ));
  };

  return (
    <Link to={`/case/${caseData._id}`}>
      <div className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-lg transition-shadow hover:border-gray-300 cursor-pointer h-full">
        <div className="flex justify-between items-start mb-4">
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-gray-900 truncate">
              {caseData.title}
            </h3>
            <p className="text-sm text-gray-500 line-clamp-2 mt-1">
              {caseData.description || "No description"}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-medium ml-2 flex-shrink-0 ${getStatusColor(
              caseData.status
            )}`}
          >
            {getStatusLabel(caseData.status)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Users size={16} className="text-gray-400" />
            <div className="flex -space-x-2">
              {getMemberAvatars(caseData.members)}
            </div>
            {caseData.members.length > 3 && (
              <span className="text-xs text-gray-500">
                +{caseData.members.length - 3}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Calendar size={14} />
            {formatDate(caseData.updatedAt)}
          </div>
        </div>

        {caseData.tags && caseData.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {caseData.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded"
              >
                {tag}
              </span>
            ))}
            {caseData.tags.length > 2 && (
              <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">
                +{caseData.tags.length - 2}
              </span>
            )}
          </div>
        )}
      </div>
    </Link>
  );
};

export default CaseCard;
