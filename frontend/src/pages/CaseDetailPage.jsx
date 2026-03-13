import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { caseAPI } from "../api/cases.js";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  Users,
  AlertCircle,
  Edit2,
  Archive,
  Mail,
  GitBranch,
} from "lucide-react";
import EvidencePanel from "../components/evidence/EvidencePanel";
import GraphPanel from "../components/graph/GraphPanel";
import TimelinePanel from "../components/timeline/TimelinePanel";
import NotesPanel from "../components/notes/NotesPanel";
import VoicePanel from "../components/voice/VoicePanel";
import IdentityMatcher from "../components/identity/IdentityMatcher";
import InvestigationChat from "../components/chat/InvestigationChat";
import { SocketProvider } from "../context/SocketContext";

const CaseDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userData = useSelector((state) => state.user.userData);

  const [activeTab, setActiveTab] = useState("evidence");
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");
  const [editedDesc, setEditedDesc] = useState("");
  const [showAddMember, setShowAddMemberModal] = useState(false);
  const [memberEmail, setMemberEmail] = useState("");

  const { data: caseData, isLoading, isError, error } = useQuery({
    queryKey: ["case", id],
    queryFn: () => caseAPI.getCase(id),
  });

  const updateMutation = useMutation({
    mutationFn: (data) => caseAPI.updateCase(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["case", id] });
      queryClient.invalidateQueries({ queryKey: ["cases"] });
      toast.success("Case updated");
      setIsEditingTitle(false);
      setIsEditingDesc(false);
    },
    onError: () => {
      toast.error("Failed to update case");
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: (email) => caseAPI.addMember(id, email),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["case", id] });
      toast.success("Member added successfully");
      setMemberEmail("");
      setShowAddMemberModal(false);
    },
    onError: (error) => {
      toast.error(
        error.response?.data?.message || "Failed to add member"
      );
    },
  });

  const toggleArchiveMutation = useMutation({
    mutationFn: () => caseAPI.toggleArchiveCase(id),
    onSuccess: (updatedCase) => {
      queryClient.invalidateQueries({ queryKey: ["case", id] });
      queryClient.invalidateQueries({ queryKey: ["cases"] });
      const message = updatedCase.status === "archived" ? "Case archived" : "Case reactivated";
      toast.success(message);
    },
    onError: () => {
      toast.error("Failed to update case status");
    },
  });

  const analyzeMutation = useMutation({
    mutationFn: () => caseAPI.analyzeCase(id),
    onSuccess: (data) => {
      toast.success(
        `Analysis started! ${data?.evidenceCount || ""} evidence items are being linked. Edges will appear shortly — use the Refresh button in the graph.`
      );
    },
    onError: (error) => {
      if (error.response?.status === 400) {
        toast.error(
          error.response?.data?.error || "Add at least 2 pieces of evidence before analyzing."
        );
      } else {
        toast.error("Failed to start analysis");
      }
    },
  });

  const handleSaveTitle = () => {
    if (editedTitle.trim()) {
      updateMutation.mutate({ title: editedTitle.trim() });
    }
  };

  const handleSaveDesc = () => {
    updateMutation.mutate({ description: editedDesc });
  };

  const handleEditTitle = () => {
    setEditedTitle(caseData?.title || "");
    setIsEditingTitle(true);
  };

  const handleEditDesc = () => {
    setEditedDesc(caseData?.description || "");
    setIsEditingDesc(true);
  };

  const handleAddMember = () => {
    if (!memberEmail.trim()) {
      toast.error("Please enter an email address");
      return;
    }
    addMemberMutation.mutate(memberEmail.trim());
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full border-4 border-gray-200 border-t-black animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading case...</p>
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
            <h3 className="font-semibold text-red-900">Error Loading Case</h3>
          </div>
          <p className="text-sm text-red-700 mb-4">
            {error?.message || "Failed to load case. Please try again."}
          </p>
          <button
            onClick={() => navigate("/cases")}
            className="text-blue-600 hover:text-blue-800 font-medium text-sm"
          >
            Back to Cases
          </button>
        </div>
      </div>
    );
  }

  const isOwner = caseData?.members.some(
    (m) => m.role === "owner" && m.uid === caseData.createdBy
  );

  const currentUserMember = caseData?.members.find(
    (m) => m.uid === userData?._id
  );
  const caseUserRole = currentUserMember?.role || "viewer";

  const tabs = [
    { id: "evidence", label: "Evidence" },
    { id: "graph", label: "Graph" },
    { id: "timeline", label: "Timeline" },
    { id: "notes", label: "Notes" },
    { id: "voice", label: "Voice Channel" },
    { id: "identity", label: "Identity Matcher" },
  ];

  return (
    <SocketProvider 
      caseId={id} 
      userId={userData?._id} 
      userName={userData?.displayName}
    >
      <div className="min-h-screen bg-gray-50">
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-6xl mx-auto px-6 py-6">
            <button
              onClick={() => navigate("/cases")}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4"
            >
              <ArrowLeft size={20} />
              Back to Cases
            </button>

            <div className="flex justify-between items-start gap-4">
              <div className="flex-1">
                {isEditingTitle ? (
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={editedTitle}
                      onChange={(e) => setEditedTitle(e.target.value)}
                      className="flex-1 text-3xl font-bold px-4 py-2 border border-black rounded-lg focus:outline-none"
                      autoFocus
                    />
                    <button
                      onClick={handleSaveTitle}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                      disabled={updateMutation.isPending}
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setIsEditingTitle(false)}
                      className="px-4 py-2 bg-gray-300 text-gray-900 rounded-lg hover:bg-gray-400"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 mb-2">
                    <h1 className="text-3xl font-bold text-gray-900">
                      {caseData?.title}
                    </h1>
                    <button
                      onClick={handleEditTitle}
                      className="p-2 hover:bg-gray-100 rounded-lg transition"
                    >
                      <Edit2 size={20} className="text-gray-600" />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-4">
                  <span
                    className={`px-3 py-1 rounded-full text-sm font-medium ${
                      caseData?.status === "active"
                        ? "bg-green-100 text-green-800"
                        : caseData?.status === "closed"
                        ? "bg-blue-100 text-blue-800"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {caseData?.status.charAt(0).toUpperCase() +
                      caseData?.status.slice(1)}
                  </span>

                  <div className="flex items-center gap-2">
                    {caseData?.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => analyzeMutation.mutate()}
                  disabled={analyzeMutation.isPending}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition flex items-center gap-2 disabled:opacity-50"
                >
                  <GitBranch size={18} />
                  {analyzeMutation.isPending ? "Analyzing..." : "Analyze"}
                </button>

                {isOwner && (
                  <button
                    onClick={() => toggleArchiveMutation.mutate()}
                    disabled={toggleArchiveMutation.isPending}
                    className={`px-4 py-2 rounded-lg transition flex items-center gap-2 disabled:opacity-50 ${
                      caseData?.status === "archived"
                        ? "border border-green-300 text-green-600 hover:bg-green-50"
                        : "border border-red-300 text-red-600 hover:bg-red-50"
                    }`}
                  >
                    <Archive size={18} />
                    {caseData?.status === "archived" ? "Reactivate" : "Archive"}
                  </button>
                )}
              </div>
            </div>

            {isEditingDesc ? (
              <div className="mt-4 flex gap-2">
                <textarea
                  value={editedDesc}
                  onChange={(e) => setEditedDesc(e.target.value)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-black resize-none"
                  rows={3}
                  autoFocus
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSaveDesc}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                    disabled={updateMutation.isPending}
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setIsEditingDesc(false)}
                    className="px-4 py-2 bg-gray-300 text-gray-900 rounded-lg hover:bg-gray-400"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={handleEditDesc}
                className="mt-4 p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition"
              >
                <p className="text-gray-700">
                  {caseData?.description || (
                    <span className="text-gray-400 italic">
                      No description yet. Click to add one.
                    </span>
                  )}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-6 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <div className="lg:col-span-1">
              <div className="bg-white rounded-lg border border-gray-200 p-4">
                <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Users size={20} />
                  Team Members
                </h3>

                <div className="space-y-3">
                  {caseData?.members.map((member) => (
                    <div
                      key={member.uid}
                      className="p-3 bg-gray-50 rounded-lg text-sm"
                    >
                      <div className="font-medium text-gray-900">
                        {member.displayName}
                      </div>
                      <div className="text-gray-600 text-xs truncate">
                        {member.email}
                      </div>
                      <div className="mt-1">
                        <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs">
                          {member.role}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {isOwner && (
                  <button
                    onClick={() => setShowAddMemberModal(true)}
                    className="w-full mt-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition text-sm font-medium flex items-center justify-center gap-2"
                  >
                    <Mail size={16} />
                    Add Member
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-3">
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="border-b border-gray-200 overflow-x-auto">
                  <div className="flex">
                    {tabs.map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-6 py-4 font-medium text-sm transition border-b-2 ${
                          activeTab === tab.id
                            ? "border-black text-gray-900"
                            : "border-transparent text-gray-600 hover:text-gray-900"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-6">
                  {activeTab === "evidence" && (
                    <div className="h-[600px] -mx-6 -my-6 flex flex-col">
                      <EvidencePanel
                        caseId={id}
                        caseUserRole={caseUserRole}
                        currentUserId={userData?._id}
                      />
                    </div>
                  )}
                  {activeTab === "graph" && (
                    <div className="h-[600px] -mx-6 -my-6 flex flex-col">
                      <GraphPanel
                        caseId={id}
                        onAnalyzeCase={() => analyzeMutation.mutate()}
                      />
                    </div>
                  )}
                  {activeTab === "timeline" && (
                    <div className="h-[800px] -mx-6 -mt-6 -mb-6 flex flex-col overflow-hidden">
                       <TimelinePanel caseId={id} />
                    </div>
                  )}
                  {activeTab === "notes" && (
                    <div className="h-[600px] -mx-6 -my-6 flex flex-col">
                      <NotesPanel caseId={id} />
                    </div>
                  )}
                  {activeTab === "voice" && (
                    <div className="h-[600px] -mx-6 -my-6 flex flex-col">
                      <VoicePanel caseId={id} />
                    </div>
                  )}
                  {activeTab === "identity" && (
                    <div className="h-[600px] -mx-6 -my-6 flex flex-col">
                      <IdentityMatcher caseId={id} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {showAddMember && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-lg p-6 max-w-sm w-full">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Add Team Member
              </h2>

              <input
                type="email"
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="Enter member's email"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-black transition mb-4"
                disabled={addMemberMutation.isPending}
              />

              <div className="flex gap-3">
                <button
                  onClick={handleAddMember}
                  disabled={addMemberMutation.isPending}
                  className="flex-1 bg-black text-white py-2 rounded-lg hover:bg-gray-900 transition disabled:opacity-50"
                >
                  {addMemberMutation.isPending ? "Adding..." : "Add Member"}
                </button>
                <button
                  onClick={() => setShowAddMemberModal(false)}
                  disabled={addMemberMutation.isPending}
                  className="flex-1 border border-gray-300 text-gray-900 py-2 rounded-lg hover:bg-gray-50 transition disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* Floating Chat */}
        <InvestigationChat 
          caseId={id} 
          currentUser={{ 
            id: userData?._id, 
            name: userData?.displayName,
            avatar: userData?.photoURL 
          }} 
        />
      </div>
    </SocketProvider>
  );
};

export default CaseDetailPage;
