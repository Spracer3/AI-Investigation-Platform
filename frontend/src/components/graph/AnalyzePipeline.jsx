import { Clock, Database, FileText, Cpu, CheckCircle, AlertCircle, GitBranch } from "lucide-react";

const STEPS = [
  {
    phase: "queued",
    step: 1,
    label: "Loading evidence",
    sub: "Fetching case evidence from database",
    icon: Clock,
  },
  {
    phase: "registering",
    step: 2,
    label: "Extracting text from files",
    sub: "Reading content from uploaded evidence",
    icon: FileText,
  },
  {
    phase: "extracting",
    step: 3,
    label: "Mining entities with AI",
    sub: "Identifying people, places & organizations",
    icon: Database,
  },
  {
    phase: "detecting",
    step: 4,
    label: "Building relationship graph",
    sub: "Creating entity connection network",
    icon: Cpu,
  },
  {
    phase: "complete",
    step: 5,
    label: "Graph ready!",
    sub: "Investigation map has been updated",
    icon: GitBranch,
  },
];

export default function AnalyzePipeline({ status, onDone }) {
  if (!status || status.phase === "idle") return null;

  const currentStep = status.step || 0;
  const isComplete = status.phase === "complete";
  const isError = status.phase === "error";
  const progress = isComplete ? 100 : Math.round((currentStep / 5) * 100);

  return (
    <div className="absolute inset-0 bg-gray-950/92 backdrop-blur-sm flex items-center justify-center z-20 rounded-lg">
      <div className="bg-gray-800 border border-gray-600 rounded-2xl p-6 w-[380px] shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <div
            className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
              isComplete
                ? "bg-green-400"
                : isError
                ? "bg-red-400"
                : "bg-indigo-400 animate-pulse"
            }`}
          />
          <h2 className="text-white font-semibold text-sm">
            {isComplete
              ? "Analysis Complete!"
              : isError
              ? "Analysis Failed"
              : "Analyzing Case Evidence..."}
          </h2>
        </div>

        {/* Steps */}
        <div className="space-y-2 mb-5">
          {STEPS.map((s) => {
            const isDone = currentStep > s.step || (isComplete && s.step <= 5);
            const isActive = currentStep === s.step && !isComplete && !isError;
            const Icon = s.icon;

            return (
              <div
                key={s.phase}
                className={`flex items-start gap-3 px-3 py-2.5 rounded-xl transition-all duration-300 ${
                  isActive
                    ? "bg-indigo-950/60 border border-indigo-700/60"
                    : isDone
                    ? "opacity-75"
                    : "opacity-25"
                }`}
              >
                {/* Icon / spinner / check */}
                <div className="flex-shrink-0 mt-0.5">
                  {isDone ? (
                    <CheckCircle size={15} className="text-green-400" />
                  ) : isActive ? (
                    <div className="w-[15px] h-[15px] border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Icon size={15} className="text-gray-500" />
                  )}
                </div>

                {/* Label */}
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-xs font-medium leading-tight ${
                      isDone
                        ? "text-green-300"
                        : isActive
                        ? "text-white"
                        : "text-gray-500"
                    }`}
                  >
                    {s.label}
                  </p>
                  {(isDone || isActive) && (
                    <p className="text-xs text-gray-400 mt-0.5 leading-snug">
                      {isActive && status.detail ? status.detail : s.sub}
                    </p>
                  )}
                </div>
              </div>
            );
          })}

          {/* Error state */}
          {isError && (
            <div className="flex items-start gap-3 px-3 py-2.5 rounded-xl bg-red-950/50 border border-red-700/60">
              <AlertCircle size={15} className="text-red-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-medium text-red-300">Analysis failed</p>
                {status.detail && (
                  <p className="text-xs text-red-400 mt-0.5 truncate">{status.detail}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Progress bar */}
        <div className="h-1 bg-gray-700 rounded-full overflow-hidden mb-4">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              isComplete ? "bg-green-500" : isError ? "bg-red-500" : "bg-indigo-500"
            }`}
            style={{ width: `${isError ? 100 : progress}%` }}
          />
        </div>

        {/* Step counter / message */}
        {!isComplete && !isError && (
          <p className="text-xs text-gray-500 text-center mb-4">
            Step {currentStep} of 5
            {status.detail ? ` · ${status.detail}` : ""}
          </p>
        )}

        {/* Action button */}
        {(isComplete || isError) && (
          <button
            onClick={onDone}
            className={`w-full py-2 rounded-lg text-sm font-medium transition ${
              isComplete
                ? "bg-green-600 hover:bg-green-700 text-white"
                : "bg-gray-700 hover:bg-gray-600 text-gray-200"
            }`}
          >
            {isComplete ? "View Graph →" : "Close"}
          </button>
        )}
      </div>
    </div>
  );
}
