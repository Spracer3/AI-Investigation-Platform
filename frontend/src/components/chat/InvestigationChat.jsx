/**
 * InvestigationChat.jsx
 * ─────────────────────────────────────────────────────────────────
 * Real-time collaborative chat panel for the Investigation Platform.
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { Send, Minimize2, Maximize2, Paperclip, ChevronDown, ChevronUp } from "lucide-react";
import { useSocket } from "../../context/SocketContext";

// ─── helpers ────────────────────────────────────────────────────
const fmt = (ts) => {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const fmtDate = (ts) => {
  const d = new Date(ts);
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
};

const isSameDay = (a, b) => {
  const da = new Date(a), db = new Date(b);
  return da.toDateString() === db.toDateString();
};

const initials = (name = "") =>
  name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);

const HUES = [210, 160, 280, 30, 340, 60, 190];
const avatarHue = (id = "") =>
  HUES[id.charCodeAt(id.length - 1) % HUES.length];

const MSG_TYPES = {
  TEXT: "TEXT",
  EVIDENCE_LINK: "EVIDENCE_LINK",
  SYSTEM: "SYSTEM",
  AI_INSIGHT: "AI_INSIGHT",
};

// ─── sub-components ─────────────────────────────────────────────
function Avatar({ user, size = 32 }) {
  const hue = avatarHue(user.id);
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: `hsl(${hue},55%,42%)`,
        color: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.36,
        fontWeight: 700,
        flexShrink: 0,
        letterSpacing: 0.5,
        userSelect: "none",
      }}
    >
      {user.avatar || initials(user.name)}
    </div>
  );
}

function PresenceDot({ online }) {
  return (
    <span
      style={{
        display: "inline-block",
        width: 8,
        height: 8,
        borderRadius: "50%",
        background: online ? "#22c55e" : "#6b7280",
        marginRight: 6,
        flexShrink: 0,
      }}
    />
  );
}

function SystemMessage({ msg }) {
  return (
    <div style={{ textAlign: "center", margin: "8px 0" }}>
      <span
        style={{
          fontSize: 11,
          color: "#94a3b8",
          background: "#1e293b",
          padding: "3px 10px",
          borderRadius: 20,
          letterSpacing: 0.3,
        }}
      >
        {msg.text}
      </span>
    </div>
  );
}

function DateDivider({ label }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        margin: "16px 0 8px",
      }}
    >
      <div style={{ flex: 1, height: 1, background: "#1e293b" }} />
      <span style={{ fontSize: 11, color: "#475569", fontWeight: 600 }}>
        {label}
      </span>
      <div style={{ flex: 1, height: 1, background: "#1e293b" }} />
    </div>
  );
}

function EvidencePill({ evidence }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        background: "rgba(99,102,241,0.15)",
        border: "1px solid rgba(99,102,241,0.35)",
        borderRadius: 6,
        padding: "2px 8px",
        fontSize: 12,
        color: "#a5b4fc",
        cursor: "pointer",
        verticalAlign: "middle",
        fontWeight: 500,
      }}
      title={`Evidence: ${evidence.title}`}
    >
      <span style={{ fontSize: 10 }}>📎</span>
      {evidence.title}
    </span>
  );
}

function ChatBubble({ msg, isSelf, evidenceItems = [] }) {
  if (msg.type === MSG_TYPES.SYSTEM) return <SystemMessage msg={msg} />;

  const isAI = msg.type === MSG_TYPES.AI_INSIGHT;
  const linkedEvidence = msg.evidenceId
    ? evidenceItems.find((e) => e.id === msg.evidenceId)
    : null;

  return (
    <div
      style={{
        display: "flex",
        gap: 8,
        flexDirection: isSelf ? "row-reverse" : "row",
        alignItems: "flex-end",
        marginBottom: 4,
      }}
    >
      {!isSelf && (
        <Avatar
          user={isAI ? { id: "ai", name: "AI", avatar: "AI" } : msg.sender}
          size={28}
        />
      )}

      <div style={{ maxWidth: "72%", minWidth: 60 }}>
        {!isSelf && (
          <div
            style={{
              fontSize: 11,
              color: "#64748b",
              marginBottom: 3,
              paddingLeft: 2,
              fontWeight: 600,
            }}
          >
            {isAI ? "🤖 AI Insight" : msg.sender?.name}
          </div>
        )}

        <div
          style={{
            background: isAI
              ? "rgba(99,102,241,0.12)"
              : isSelf
              ? "#3b4fd8"
              : "#1e293b",
            border: isAI ? "1px solid rgba(99,102,241,0.3)" : "none",
            color: "#e2e8f0",
            borderRadius: isSelf ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
            padding: "9px 13px",
            fontSize: 13.5,
            lineHeight: 1.55,
            wordBreak: "break-word",
            boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
          }}
        >
          {linkedEvidence && (
            <div style={{ marginBottom: 6 }}>
              <EvidencePill evidence={linkedEvidence} />
            </div>
          )}
          <span>{msg.text}</span>
        </div>

        <div
          style={{
            fontSize: 10,
            color: "#475569",
            marginTop: 3,
            textAlign: isSelf ? "right" : "left",
            paddingLeft: isSelf ? 0 : 2,
          }}
        >
          {fmt(msg.timestamp)}
        </div>
      </div>
    </div>
  );
}

// ─── main component ──────────────────────────────────────────────
export default function InvestigationChat({
  caseId = "default-case",
  currentUser = { id: "anon", name: "Investigator", avatar: "" },
  evidenceItems = [],
  defaultOpen = true,
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [unread, setUnread] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const [showEvidencePicker, setShowEvidencePicker] = useState(false);
  const [selectedEvidence, setSelectedEvidence] = useState(null);
  
  const { socket, connected, onlineUsers } = useSocket();

  const bodyRef = useRef(null);
  const inputRef = useRef(null);
  const bottomRef = useRef(null);

  // ── socket setup ────────────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const handleHistory = (hist) => {
      setMessages(hist);
      setTimeout(() => scrollToBottom(true), 100);
    };

    const handleMessage = (msg) => {
      setMessages((prev) => [...prev, msg]);
      if (!open) setUnread((n) => n + 1);
    };

    const handleSystem = (msg) => {
      setMessages((prev) => [...prev, msg]);
    };

    socket.on("investigation:history", handleHistory);
    socket.on("investigation:message", handleMessage);
    socket.on("investigation:system", handleSystem);

    return () => {
      socket.off("investigation:history", handleHistory);
      socket.off("investigation:message", handleMessage);
      socket.off("investigation:system", handleSystem);
    };
  }, [socket, open]);

  // ── auto-scroll ─────────────────────────────────────────────
  useEffect(() => {
    if (atBottom) scrollToBottom();
  }, [messages, atBottom]);

  // ── reset unread when opened ─────────────────────────────────
  useEffect(() => {
    if (open) setUnread(0);
  }, [open]);

  const handleScroll = useCallback(() => {
    if (!bodyRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = bodyRef.current;
    const isBottom = scrollHeight - scrollTop - clientHeight < 50;
    setAtBottom(isBottom);
  }, []);

  const scrollToBottom = (instant = false) => {
    bottomRef.current?.scrollIntoView({ behavior: instant ? "auto" : "smooth" });
  };

  // ── send message ─────────────────────────────────────────────
  const sendMessage = useCallback(() => {
    if ((!text.trim() && !selectedEvidence) || !socket) return;

    const payload = {
      caseId,
      text: text.trim(),
      type: selectedEvidence ? MSG_TYPES.EVIDENCE_LINK : MSG_TYPES.TEXT,
      evidenceId: selectedEvidence ? selectedEvidence.id : null,
    };

    // Optimistic update
    const tempMsg = {
      id: `temp-${Date.now()}`,
      caseId,
      sender: currentUser,
      text: payload.text,
      type: payload.type,
      evidenceId: payload.evidenceId,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, tempMsg]);

    socket.emit("investigation:message", payload);

    setText("");
    setSelectedEvidence(null);
    setShowEvidencePicker(false);
    setAtBottom(true);
    inputRef.current?.focus();
  }, [text, selectedEvidence, caseId, currentUser, socket]);

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // ── grouped messages (date separators, consecutive bubble merge) ──
  const rendered = [];
  let lastDate = null;
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const prev = messages[i - 1];
    
    // Date divider
    if (!lastDate || !isSameDay(lastDate, msg.timestamp)) {
      rendered.push(
        <DateDivider key={`date-${msg.id}`} label={fmtDate(msg.timestamp)} />
      );
      lastDate = msg.timestamp;
    }

    const isSelf = msg.sender?.id === currentUser.id;
    rendered.push(
      <ChatBubble
        key={msg.id}
        msg={msg}
        isSelf={isSelf}
        evidenceItems={evidenceItems}
      />
    );
  }

  // ── collapsed button ─────────────────────────────────────────
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 flex items-center gap-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full px-5 py-3 shadow-xl transition-all z-50 group"
      >
        <div className="relative">
          <Send size={20} />
          {unread > 0 && (
            <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-bold w-5 h-5 flex items-center justify-center rounded-full border-2 border-indigo-600">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </div>
        <span className="font-semibold text-sm">Investigation Chat</span>
        
        {/* Avatars preview */}
        {onlineUsers.length > 0 && (
          <div className="flex -space-x-2 pl-2 border-l border-indigo-500/50">
            {onlineUsers.slice(0, 3).map((u) => (
              <div
                key={u.id}
                title={u.name}
                className="w-6 h-6 rounded-full bg-gray-800 border-2 border-indigo-600 flex items-center justify-center text-[10px] text-white overflow-hidden"
              >
                {u.name?.[0]?.toUpperCase()}
              </div>
            ))}
          </div>
        )}
      </button>
    );
  }

  // ── full panel ───────────────────────────────────────────────
  return (
    <div className="fixed bottom-6 right-6 w-[380px] h-[600px] bg-gray-900 border border-gray-700 rounded-xl shadow-2xl flex flex-col overflow-hidden z-50 animate-in slide-in-from-bottom-10 fade-in duration-200">
      
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-gray-800 border-b border-gray-700">
        <div>
          <h3 className="text-white font-bold text-sm flex items-center gap-2">
            Investigation Chat
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-gray-700 border border-gray-600 text-[10px] text-green-400 font-mono">
              <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            {onlineUsers.length} online · Case specific
          </p>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="text-gray-400 hover:text-white transition-colors p-1"
        >
          <ChevronDown size={20} />
        </button>
      </div>

      {/* Messages */}
      <div 
        ref={bodyRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 space-y-1 bg-gradient-to-b from-gray-900 to-gray-900/95 scrollbar-thin scrollbar-thumb-gray-700"
      >
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-gray-500 opacity-60">
            <Send size={40} strokeWidth={1} className="mb-2" />
            <p className="text-sm">Start the discussion</p>
          </div>
        )}
        {rendered}
        <div ref={bottomRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 bg-gray-800 border-t border-gray-700">
        
        {/* Evidence Picker */}
        {showEvidencePicker && (
          <div className="absolute bottom-[70px] left-3 right-3 bg-gray-800 border border-gray-600 rounded-lg shadow-xl max-h-48 overflow-y-auto p-2">
             <div className="text-xs text-gray-400 font-semibold mb-2 px-2">LINK EVIDENCE</div>
             {evidenceItems.length === 0 ? (
                <div className="text-xs text-gray-500 px-2 pb-1">No evidence found in this case.</div>
             ) : (
                evidenceItems.map(e => (
                   <div 
                      key={e.id}
                      onClick={() => {
                         setSelectedEvidence(e);
                         setShowEvidencePicker(false);
                         inputRef.current?.focus();
                      }}
                      className="flex items-center gap-2 p-2 hover:bg-gray-700 rounded cursor-pointer text-sm text-gray-200"
                   >
                     <span>📎</span>
                     <span className="truncate">{e.title}</span>
                   </div>
                ))
             )}
          </div>
        )}

        {/* Selected Evidence Preview */}
        {selectedEvidence && (
           <div className="flex items-center justify-between bg-indigo-500/20 border border-indigo-500/40 rounded px-3 py-2 mb-2">
              <span className="text-xs text-indigo-300 font-semibold flex items-center gap-2">
                 📎 Linking: {selectedEvidence.title}
              </span>
              <button 
                onClick={() => setSelectedEvidence(null)}
                className="text-indigo-300 hover:text-white text-xs"
              >
                 ✕
              </button>
           </div>
        )}

        <div className="flex gap-2">
          <button
             onClick={() => setShowEvidencePicker(!showEvidencePicker)}
             className={`p-2 rounded text-gray-400 hover:text-white hover:bg-gray-700 transition-colors ${showEvidencePicker || selectedEvidence ? 'text-indigo-400 bg-gray-700' : ''}`}
             title="Link Evidence"
          >
             <Paperclip size={20} />
          </button>
          
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            className="flex-1 bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 font-medium"
          />
          
          <button
            onClick={sendMessage}
            disabled={!text.trim() && !selectedEvidence}
            className="p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            <Send size={18} />
          </button>
        </div>
        <div className="text-[10px] text-gray-500 mt-2 px-1 flex justify-between">
           <span>Shift+Enter for newline</span>
           <span>{onlineUsers.length} online</span>
        </div>
      </div>
    </div>
  );
}
