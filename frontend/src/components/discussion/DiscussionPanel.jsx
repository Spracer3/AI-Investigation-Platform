import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Brain, X, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

const DiscussionPanel = ({ caseId }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [transcripts, setTranscripts] = useState([]);
  
  // Ask AI state
  const [isAskingAI, setIsAskingAI] = useState(false);
  const [aiAnswer, setAiAnswer] = useState(null);
  const [showAIModal, setShowAIModal] = useState(false);
  const aiRecorderRef = useRef(null);
  const aiStreamRef = useRef(null);
  
  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const recordingTimeoutRef = useRef(null);
  const isComponentMounted = useRef(true);

  useEffect(() => {
    isComponentMounted.current = true;
    socketRef.current = new WebSocket("ws://localhost:8000/ws");
    
    socketRef.current.onmessage = async (message) => {
        const data = JSON.parse(message.data);
        
        if (data.type === "offer") {
            const config = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
            pcRef.current = new RTCPeerConnection(config);
            
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                localStreamRef.current = stream;
                
                stream.getTracks().forEach(track => {
                    pcRef.current.addTrack(track, stream);
                });
                
                startRecordingLoop(stream, "User2"); 
                
                pcRef.current.ontrack = (event) => {
                    const audio = document.createElement("audio");
                    audio.srcObject = event.streams[0];
                    audio.autoplay = true;
                    document.body.appendChild(audio);
                };
                
                await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.offer));
                for (const candidate of pendingCandidatesRef.current) {
                    await pcRef.current.addIceCandidate(candidate);
                }
                pendingCandidatesRef.current = [];
                
                const answer = await pcRef.current.createAnswer();
                await pcRef.current.setLocalDescription(answer);
                
                socketRef.current.send(JSON.stringify({
                    type: "answer",
                    answer: answer
                }));
                
                setIsRecording(true);
            } catch (err) {
                console.error("Error setting up connection", err);
            }
        }
        
        if (data.type === "answer") {
            if (pcRef.current) {
                await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
            }
        }
        
        if (data.type === "candidate") {
            if (pcRef.current?.remoteDescription) {
                await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
            } else {
                pendingCandidatesRef.current.push(new RTCIceCandidate(data.candidate));
            }
        }
        
        if (data.type === "transcript") {
            setTranscripts(prev => {
                // Prevent duplicate transcripts by checking speaker and time 
                const isDuplicate = prev.some(t => t.time === data.transcript.time && t.speaker === data.transcript.speaker && t.text === data.transcript.text);
                if (isDuplicate) return prev;
                return [...prev, data.transcript];
            });
        }
    };

    return () => {
        isComponentMounted.current = false;
        if (socketRef.current) {
            socketRef.current.close();
        }
        stopCall();
    };
  }, []);

  const detectSpeech = (stream) => {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = audioContext.createAnalyser();
    const mic = audioContext.createMediaStreamSource(stream);
    mic.connect(analyser);
    analyser.fftSize = 512;
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    return () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        return avg > 20;
    };
  };

  const startRecordingLoop = useCallback((stream, speaker) => {
    const isSpeaking = detectSpeech(stream);

    const recordChunk = () => {
        if (!stream.active || !isComponentMounted.current) return;

        if (!isSpeaking()) {
            recordingTimeoutRef.current = setTimeout(recordChunk, 1000);
            return;
        }

        const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });

        recorder.ondataavailable = async (event) => {
            if (event.data.size > 0) {
                const formData = new FormData();
                formData.append("file", event.data, "audio.webm");
                formData.append("speaker", speaker);
                
                // Allow backend to associate transcription to this case
                if (caseId) {
                    formData.append("caseId", caseId);
                }

                try {
                    const response = await fetch("http://localhost:8000/transcribe", {
                        method: "POST",
                        body: formData
                    });
                    
                    if (response.ok) {
                        const transcriptData = await response.json();
                        if (transcriptData && transcriptData.text) {
                            setTranscripts(prev => {
                                const isDuplicate = prev.some(t => t.time === transcriptData.time && t.speaker === transcriptData.speaker && t.text === transcriptData.text);
                                if (isDuplicate) return prev;
                                return [...prev, transcriptData];
                            });
                            
                            if (socketRef.current?.readyState === WebSocket.OPEN) {
                                socketRef.current.send(JSON.stringify({
                                    type: "transcript",
                                    transcript: transcriptData
                                }));
                            }
                        }
                    }
                } catch (e) {
                    console.error("Transcription error:", e);
                }
            }
        };

        recorder.start();

        recordingTimeoutRef.current = setTimeout(() => {
            if (recorder.state === "recording") {
                recorder.stop();
                if (stream.active) {
                    recordChunk();
                }
            }
        }, 3000);
    };

    recordChunk();
  }, [caseId]);

  const startCall = async () => {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
        
        startRecordingLoop(stream, "User1");
        
        const config = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
        pcRef.current = new RTCPeerConnection(config);
        
        stream.getTracks().forEach(track => {
            pcRef.current.addTrack(track, stream);
        });

        pcRef.current.ontrack = (event) => {
            const audio = document.createElement("audio");
            audio.srcObject = event.streams[0];
            audio.autoplay = true;
            document.body.appendChild(audio);
        };

        pcRef.current.onicecandidate = (event) => {
            if (event.candidate && socketRef.current?.readyState === WebSocket.OPEN) {
                socketRef.current.send(JSON.stringify({
                    type: "candidate",
                    candidate: event.candidate
                }));
            }
        };

        const offer = await pcRef.current.createOffer();
        await pcRef.current.setLocalDescription(offer);

        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                type: "offer",
                offer: offer
            }));
        }
        
        setIsRecording(true);
    } catch (err) {
        console.error("Failed to start call", err);
        setIsRecording(false);
    }
  };

  const stopCall = () => {
    setIsRecording(false);
    
    if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => track.stop());
        localStreamRef.current = null;
    }
    
    if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
    }
    
    if (recordingTimeoutRef.current) {
        clearTimeout(recordingTimeoutRef.current);
        recordingTimeoutRef.current = null;
    }
  };

  const toggleRecording = () => {
    if (isRecording) {
      stopCall();
    } else {
      startCall();
    }
  };

  const stopAskAI = () => {
    if (aiRecorderRef.current && aiRecorderRef.current.state === "recording") {
        aiRecorderRef.current.stop();
        // The recorder.ondataavailable will fire and handle the API call + UI processing state
    }
  };

  const startAskAI = async () => {
    // If already in asking state but still recording, stop it manually
    if (isAskingAI === true) {
        stopAskAI();
        return;
    }

    try {
      setAiAnswer(null);
      setShowAIModal(true);
      setIsAskingAI(true);
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      aiStreamRef.current = stream;
      
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      aiRecorderRef.current = recorder;
      
      recorder.ondataavailable = async (event) => {
          if (event.data.size > 0) {
              setIsAskingAI("processing"); // UI state for loading
              
              const formData = new FormData();
              formData.append("file", event.data, "question.webm");
              if (caseId) {
                formData.append("case_id", caseId);
              }
      
              try {
                  const response = await fetch("http://localhost:8000/ask-ai", {
                      method: "POST",
                      body: formData
                  });
                  const data = await response.json();
                  setAiAnswer(data.answer);
              } catch (e) {
                  console.error("AI question error:", e);
                  setAiAnswer("Error reaching AI service.");
              } finally {
                  setIsAskingAI(false);
                  if (aiStreamRef.current) {
                      aiStreamRef.current.getTracks().forEach(track => track.stop());
                      aiStreamRef.current = null;
                  }
              }
          }
      };
      
      recorder.start();
      // Removed the 4s timeout. Now relies on the user clicking the Mic button to stop.
      
    } catch (err) {
      console.error("Failed to start AI recording", err);
      setIsAskingAI(false);
    }
  };

  const closeAIModal = () => {
      setShowAIModal(false);
      setAiAnswer(null);
      setIsAskingAI(false);
      
      if (aiRecorderRef.current && aiRecorderRef.current.state === "recording") {
          aiRecorderRef.current.stop();
      }
      if (aiStreamRef.current) {
          aiStreamRef.current.getTracks().forEach(track => track.stop());
          aiStreamRef.current = null;
      }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-lg border border-gray-200 items-center justify-center p-8">
      <div className="text-center mb-12">
        <h3 className="text-2xl font-semibold text-gray-900 mb-3">Audio Discussion</h3>
        <p className="text-gray-500 max-w-sm mx-auto">
          Record your investigation notes and case discussions. Focus on the details while we handle the transcription.
        </p>
      </div>
      
      <div className="flex gap-8 items-center">
        <button
          onClick={startAskAI}
          disabled={isRecording}
          className="w-16 h-16 rounded-full bg-indigo-100 hover:bg-indigo-200 flex items-center justify-center transition disabled:opacity-50"
          title="Ask AI"
        >
          <Brain size={28} className="text-indigo-600" />
        </button>

        <button
          onClick={toggleRecording}
          className={`w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl ${
            isRecording 
              ? 'bg-red-500 hover:bg-red-600 ring-8 ring-red-100 animate-pulse' 
              : 'bg-black hover:bg-gray-800 hover:scale-105'
          }`}
        >
          {isRecording ? (
            <MicOff size={48} className="text-white" />
          ) : (
            <Mic size={48} className="text-white" />
          )}
        </button>
        
        {/* Placeholder for symmetry */}
        <div className="w-16 h-16"></div>
      </div>
      
      <div className="mt-6 h-8 flex items-center justify-center">
        {isRecording ? (
          <span className="text-red-500 font-medium tracking-wide">
            ● MEETING IN PROGRESS...
          </span>
        ) : (
          <span className="text-gray-400 font-medium">
            Tap the microphone to start
          </span>
        )}
      </div>

      {transcripts.length > 0 && (
        <div className="mt-8 w-full max-w-2xl bg-gray-50 rounded-xl border border-gray-200 p-6 shadow-inner flex flex-col gap-4 max-h-64 overflow-y-auto">
          <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 border-b border-gray-200 pb-2">
            Live Meeting Notes
          </h4>
          {transcripts.map((t, idx) => (
            <div key={idx} className="flex gap-4">
              <span className="text-xs text-gray-400 font-medium whitespace-nowrap min-w-[60px] pt-1">
                {t.time}
              </span>
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-gray-900 mb-1">
                  {t.speaker}
                </span>
                <span className="text-sm text-gray-700 leading-relaxed bg-white px-3 py-2 rounded-lg border border-gray-100 shadow-sm">
                  {t.text}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI Ask Modal */}
      {showAIModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl p-8 max-w-lg w-full relative shadow-2xl">
                <button 
                  onClick={closeAIModal}
                  className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-900 rounded-full hover:bg-gray-100 transition"
                >
                    <X size={20} />
                </button>
                
                <div className="flex flex-col items-center">
                    <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mb-6">
                        <Brain size={32} className="text-indigo-600" />
                    </div>
                    
                    <h3 className="text-xl font-bold text-gray-900 mb-2">Ask the Investigation AI</h3>
                    
                    {isAskingAI === true && (
                        <div className="flex flex-col items-center mt-6">
                            <button 
                                onClick={stopAskAI}
                                className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center animate-pulse mb-4 hover:bg-red-200 cursor-pointer transition"
                            >
                                <Mic size={32} className="text-red-600" />
                            </button>
                            <p className="text-gray-600 font-medium">Recording... Click the mic to stop and ask!</p>
                        </div>
                    )}
                    
                    {isAskingAI === "processing" && (
                        <div className="flex flex-col items-center mt-6 text-indigo-600 gap-4">
                            <Loader2 size={32} className="animate-spin" />
                            <p className="font-medium">Analyzing evidence and transcripts...</p>
                        </div>
                    )}
                    
                    {aiAnswer && (
                        <div className="mt-8 w-full max-h-96 overflow-y-auto">
                            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-5 group relative prose prose-sm prose-indigo max-w-none">
                                <ReactMarkdown>{aiAnswer}</ReactMarkdown>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default DiscussionPanel;
