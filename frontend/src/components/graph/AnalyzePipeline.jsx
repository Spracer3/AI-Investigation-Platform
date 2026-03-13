import { Clock, Database, FileText, Cpu, CheckCircle2, AlertCircle, GitBranch, Loader2 } from "lucide-react";

export default function AnalyzePipeline({ status, onDone }) {
  if (!status || status.phase === "idle") return null;

  const steps = [
    { phase: "queued", label: "Queued", sub: "Waiting for resources..." },
    { phase: "registering", label: "Ingesting", sub: "Reading file contents..." },
    { phase: "extracting", label: "Extracting", sub: "Identifying entities..." },
    { phase: "detecting", label: "Connecting", sub: "Building relationships..." },
    { phase: "complete", label: "Finalizing", sub: "Graph structure ready." },
  ];

  const currentStepIndex = steps.findIndex(s => s.phase === status.phase);
  // If phase is not found (e.g. error), use -1 or handle appropriately. 
  // status.step usually comes from backend (1-5). Let's use that if available.
  const activeStep = status.step || (currentStepIndex + 1);
  
  const isComplete = status.phase === "complete";
  const isError = status.phase === "error";

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden relative group">
        
        {/* Ambient Glow */}
        <div className={`absolute top-0 left-0 w-full h-1 ${isError ? 'bg-red-500' : isComplete ? 'bg-emerald-500' : 'bg-indigo-500 animate-pulse'}`} />
        
        <div className="p-6 space-y-6">
            <div className="text-center space-y-1">
                <div className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-3 ${
                    isError ? 'bg-red-500/10 text-red-500' : 
                    isComplete ? 'bg-emerald-500/10 text-emerald-500' : 
                    'bg-indigo-500/10 text-indigo-500'
                }`}>
                    {isError ? <AlertCircle size={24} /> : 
                     isComplete ? <CheckCircle2 size={24} /> : 
                     <Loader2 size={24} className="animate-spin" />}
                </div>
                <h2 className="text-lg font-bold text-white tracking-tight">
                    {isError ? "Analysis Failed" : isComplete ? "Analysis Complete" : "Processing Evidence"}
                </h2>
                <p className="text-xs text-slate-400 font-mono">
                    {status.detail || (isError ? "An error occurred during processing." : "AI engine is analyzing case data...")}
                </p>
            </div>

            <div className="space-y-3 relative">
                {/* Connector Line */}
                <div className="absolute left-[19px] top-3 bottom-3 w-0.5 bg-slate-800 -z-10" />

                {steps.map((s, idx) => {
                    const stepNum = idx + 1;
                    const isDone = activeStep > stepNum || isComplete;
                    const isActive = activeStep === stepNum && !isComplete && !isError;

                    return (
                        <div key={s.phase} className={`flex items-center gap-4 p-2 rounded-lg transition-colors ${isActive ? 'bg-slate-800/50' : ''}`}>
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 shrink-0 transition-all ${
                                isDone ? 'bg-emerald-500 border-emerald-500 text-slate-900' :
                                isActive ? 'bg-indigo-500/20 border-indigo-500 text-indigo-400 shadow-[0_0_10px_rgba(99,102,241,0.3)]' :
                                isError && isActive ? 'bg-red-500/20 border-red-500 text-red-400' :
                                'bg-slate-900 border-slate-700 text-slate-600'
                            }`}>
                                {isDone ? <CheckCircle2 size={16} /> : 
                                 isActive ? <span className="text-xs font-bold animate-pulse">{stepNum}</span> :
                                 <span className="text-xs font-bold">{stepNum}</span>}
                            </div>
                            <div>
                                <p className={`text-sm font-bold ${
                                    isDone ? 'text-emerald-400' :
                                    isActive ? 'text-indigo-300' :
                                    'text-slate-500'
                                }`}>{s.label}</p>
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider">{s.sub}</p>
                            </div>
                        </div>
                    );
                })}
            </div>

            {(isComplete || isError) && (
                <button
                    onClick={onDone}
                    className={`w-full py-3 rounded-xl font-bold text-sm tracking-wide uppercase transition-all active:scale-95 ${
                        isComplete 
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-900 shadow-lg shadow-emerald-500/20' 
                        : 'bg-slate-800 hover:bg-slate-700 text-white'
                    }`}
                >
                    {isComplete ? "Review Knowledge Graph" : "Dismiss"}
                </button>
            )}
        </div>
      </div>
    </div>
  );
}
