import { useState, useEffect, useRef } from 'react';
import { useSocket } from '../../context/SocketContext';
import { Phone, Check, X, Mic, MicOff, User } from 'lucide-react';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export default function VoicePanel({ caseId }) {
  const { socket, onlineUsers, connected, currentUser } = useSocket();
  const [callState, setCallState] = useState('idle');
  // idle | calling | in-call | receiving
  const [remoteUser, setRemoteUser] = useState(null);
  const [muted, setMuted] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const pcRef = useRef(null);   // RTCPeerConnection
  const localStream = useRef(null);
  const remoteAudio = useRef(null);
  const timerRef = useRef(null);
  const incomingOffer = useRef(null);

  // ── Cleanup helper ────────────────────────────────────────────
  const cleanup = () => {
    pcRef.current?.close();
    pcRef.current = null;
    localStream.current?.getTracks().forEach(t => t.stop());
    localStream.current = null;
    clearInterval(timerRef.current);
    setCallState('idle');
    setRemoteUser(null);
    setCallDuration(0);
    setMuted(false);
  };

  // ── Socket event listeners ────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const handleOffer = async ({ from, fromName, offer }) => {
      incomingOffer.current = { from, fromName, offer };
      setRemoteUser({ id: from, name: fromName });
      setCallState('receiving');
    };

    const handleAnswer = async ({ from, answer }) => {
      if (pcRef.current && callState === 'calling') {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription(answer)
        );
        setCallState('in-call');
        startTimer();
      }
    };

    const handleCandidate = async ({ from, candidate }) => {
      if (pcRef.current && candidate) {
        try {
          await pcRef.current.addIceCandidate(
            new RTCIceCandidate(candidate)
          );
        } catch (err) {
          console.warn('ICE candidate error:', err);
        }
      }
    };

    const handleCallEnd = ({ from }) => {
      cleanup();
    };

    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleCandidate);
    socket.on('webrtc:call-end', handleCallEnd);

    return () => {
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleCandidate);
      socket.off('webrtc:call-end', handleCallEnd);
    };
  }, [socket, callState]);

  const startTimer = () => {
    timerRef.current = setInterval(() => {
      setCallDuration(d => d + 1);
    }, 1000);
  };

  const formatDuration = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  // ── Create RTCPeerConnection ──────────────────────────────────
  const createPC = (stream) => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    
    stream.getTracks().forEach(track => pc.addTrack(track, stream));

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket.emit('webrtc:ice-candidate', { caseId, candidate });
      }
    };

    pc.ontrack = ({ streams }) => {
      if (remoteAudio.current && streams[0]) {
        remoteAudio.current.srcObject = streams[0];
      }
    };

    pc.onconnectionstatechange = () => {
      if (['disconnected', 'failed', 'closed']
          .includes(pc.connectionState)) {
        cleanup();
      }
      if (pc.connectionState === 'connected') {
        setCallState('in-call');
        startTimer();
      }
    };

    return pc;
  };

  // ── Start call ────────────────────────────────────────────────
  const startCall = async () => {
    if (!socket || onlineUsers.length <= 1) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: true, video: false 
      });
      localStream.current = stream;
      const pc = createPC(stream);
      pcRef.current = pc;

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socket.emit('webrtc:offer', { caseId, offer });
      setCallState('calling');
    } catch (err) {
      console.error('startCall error:', err);
      cleanup();
      alert('Could not access microphone. Please check permissions.');
    }
  };

  // ── Accept incoming call ──────────────────────────────────────
  const acceptCall = async () => {
    if (!incomingOffer.current) return;
    const { offer } = incomingOffer.current;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: true, video: false 
      });
      localStream.current = stream;
      const pc = createPC(stream);
      pcRef.current = pc;

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit('webrtc:answer', { caseId, answer });
      setCallState('in-call');
      startTimer();
    } catch (err) {
      console.error('acceptCall error:', err);
      cleanup();
    }
  };

  // ── End call ──────────────────────────────────────────────────
  const endCall = () => {
    socket?.emit('webrtc:call-end', { caseId });
    cleanup();
  };

  // ── Toggle mute ───────────────────────────────────────────────
  const toggleMute = () => {
    if (localStream.current) {
      localStream.current.getAudioTracks().forEach(t => {
        t.enabled = !t.enabled;
      });
      setMuted(m => !m);
    }
  };

  // Other investigators (excluding self)
  const otherUsers = onlineUsers.filter(u => 
    u.id !== currentUser?.uid
  );

  return (
    <div className="flex flex-col items-center justify-center h-full bg-gray-900 p-6 text-center">
      <audio ref={remoteAudio} autoPlay playsInline className="hidden" />

      <div className="max-w-md w-full">
        <div className="text-4xl mb-4">🎙️</div>
        <h3 className="text-gray-200 text-lg font-bold mb-2">Voice Communication</h3>
        <p className="text-gray-500 text-sm mb-8">
          Peer-to-peer voice call with investigators
        </p>

        {/* Idle state */}
        {callState === 'idle' && (
          <div>
            <div className="mb-6">
              <div className="text-xs text-gray-500 font-semibold tracking-wider mb-3">
                ONLINE NOW
              </div>
              {otherUsers.length === 0 ? (
                <p className="text-gray-600 text-sm">
                  No other investigators online.<br />
                  Share the case link to invite collaborators.
                </p>
              ) : (
                otherUsers.map(u => (
                  <div key={u.id} className="flex items-center gap-3 p-3 bg-gray-800 rounded-lg mb-2">
                    <div className="w-8 h-8 rounded-full bg-green-500 text-white flex items-center justify-center text-sm font-bold">
                      {u.name?.[0]?.toUpperCase()}
                    </div>
                    <span className="text-gray-200 text-sm flex-1 text-left">
                      {u.name}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-green-500" />
                  </div>
                ))
              )}
            </div>
            <button
              onClick={startCall}
              disabled={otherUsers.length === 0 || !connected}
              className={`flex items-center justify-center gap-2 w-full py-3 px-8 rounded-xl font-bold transition-all ${
                otherUsers.length > 0 && connected 
                  ? 'bg-green-600 text-white hover:bg-green-700' 
                  : 'bg-gray-800 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Phone size={18} />
              Start Voice Call
            </button>
          </div>
        )}

        {/* Calling state */}
        {callState === 'calling' && (
          <div>
            <div className="text-gray-400 text-sm mb-4 animate-pulse">
              Calling investigators...
            </div>
            <div className="w-16 h-16 rounded-full border-4 border-green-500 border-t-transparent animate-spin mx-auto mb-6" />
            <button 
              onClick={endCall}
              className="bg-red-500 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 mx-auto hover:bg-red-600 transition-colors"
            >
              <X size={18} /> Cancel
            </button>
          </div>
        )}

        {/* Incoming call */}
        {callState === 'receiving' && (
          <div className="animate-bounce-subtle">
             <div className="text-green-500 font-bold text-lg mb-2">
              Incoming Voice Call
             </div>
             <p className="text-gray-400 mb-6">
               {remoteUser?.name} wants to talk
             </p>
             <div className="flex gap-4 justify-center">
               <button 
                onClick={acceptCall}
                className="bg-green-600 text-white p-4 rounded-full hover:bg-green-700 transition-colors shadow-lg shadow-green-900/20"
               >
                 <Phone size={24} />
               </button>
               <button 
                onClick={endCall}
                className="bg-red-500 text-white p-4 rounded-full hover:bg-red-600 transition-colors shadow-lg shadow-red-900/20"
               >
                 <X size={24} />
               </button>
             </div>
          </div>
        )}

        {/* In call state */}
        {callState === 'in-call' && (
          <div>
            <div className="text-green-500 font-bold text-lg mb-1">
               In Call
            </div>
            <p className="text-gray-400 text-sm mb-2">
              {remoteUser?.name || 'Investigator'}
            </p>
            <div className="text-gray-500 font-mono text-sm mb-8 bg-gray-800/50 inline-block px-3 py-1 rounded">
              {formatDuration(callDuration)}
            </div>
            
            <div className="flex gap-4 justify-center">
              <button 
                onClick={toggleMute}
                className={`p-4 rounded-full transition-colors ${
                  muted ? 'bg-amber-500 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                {muted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>
              <button 
                onClick={endCall}
                className="bg-red-500 text-white p-4 rounded-full hover:bg-red-600 transition-colors"
              >
                <Phone size={24} className="rotate-135" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
