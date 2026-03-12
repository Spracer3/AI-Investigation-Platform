import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { caseAPI } from "../api/cases.js";
import CaseCard from "../components/CaseCard.jsx";
import { Plus, AlertCircle } from "lucide-react";

const CasesPage = () => {
  const navigate = useNavigate();
  const { data: cases, isLoading, error, isError } = useQuery({
    queryKey: ["cases"],
    queryFn: caseAPI.getCases,
  });

  const handleNewCase = () => {
    navigate("/new-case");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full border-4 border-gray-200 border-t-black animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading cases...</p>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg border border-red-200 p-6 max-w-md w-full">
          <div className="flex items-center gap-3 mb-2">
            <AlertCircle className="text-red-500" size={20} />
            <h3 className="font-semibold text-red-900">Error Loading Cases</h3>
          </div>
          <p className="text-sm text-red-700">
            {error?.message || "Failed to load cases. Please try again."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Investigations</h1>
            <p className="text-gray-600 mt-1">
              Manage your investigation cases and collaborate with your team
            </p>
          </div>
          <button
            onClick={handleNewCase}
            className="bg-black text-white px-6 py-2.5 rounded-lg hover:bg-gray-900 transition flex items-center gap-2"
          >
            <Plus size={20} />
            New Case
          </button>
        </div>

        {!cases || cases.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
            <div className="text-gray-400 mb-4">
              <svg
                className="w-16 h-16 mx-auto"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              No cases yet
            </h3>
            <p className="text-gray-600 mb-6">
              Create your first investigation case to get started
            </p>
            <button
              onClick={handleNewCase}
              className="bg-black text-white px-6 py-2 rounded-lg hover:bg-gray-900 transition inline-flex items-center gap-2"
            >
              <Plus size={20} />
              Create First Case
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {cases.map((caseItem) => (
              <CaseCard key={caseItem._id} caseData={caseItem} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default CasesPage;
