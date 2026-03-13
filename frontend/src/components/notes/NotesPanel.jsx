import { useState, useEffect, useRef, useCallback } from 'react';
import { useSocket } from '../../context/SocketContext';

export default function NotesPanel({ caseId }) {
  const { socket, onlineUsers } = useSocket();
  const [content, setContent] = useState('');
  const [lastEditor, setLastEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const debounceRef = useRef(null);

  // Receive current note on join (from server)
  useEffect(() => {
    if (!socket) return;
    socket.emit('notes:get', { caseId });

    socket.on('notes:current', ({ content: c }) => {
      setContent(c || '');
    });

    socket.on('notes:update', ({ content: c, updatedBy, timestamp }) => {
      setContent(c);
      setLastEditor(updatedBy);
      setSaving(false);
    });

    return () => {
      socket.off('notes:current');
      socket.off('notes:update');
    };
  }, [socket]);

  const handleChange = useCallback((e) => {
    const val = e.target.value;
    setContent(val);
    setSaving(true);

    // Debounce 400ms — emit after user stops typing
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      socket?.emit('notes:update', { caseId, content: val });
      setSaving(false);
    }, 400);
  }, [socket, caseId]);

  return (
    <div className="flex flex-col h-full bg-gray-900 p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-3">
        <div>
          <h3 className="text-gray-200 text-sm font-bold m-0">
            Shared Investigation Notes
          </h3>
          <p className="text-gray-500 text-xs m-0 mt-0.5">
            Real-time collaborative notes
          </p>
        </div>
        <div className="flex items-center gap-2">
          {saving && (
            <span className="text-xs text-gray-500">
              Saving...
            </span>
          )}
          {lastEditor && !saving && (
            <span className="text-xs text-gray-500">
              Last edit: {lastEditor}
            </span>
          )}
          {/* Online avatars */}
          <div className="flex -space-x-1">
            {onlineUsers.slice(0, 4).map(u => (
              <div key={u.id} title={u.name} className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-bold border-2 border-gray-900">
                {u.name?.[0]?.toUpperCase()}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Textarea */}
      <textarea
        value={content}
        onChange={handleChange}
        placeholder="Start typing shared investigation notes...&#10;• Key findings&#10;• Suspect connections&#10;• Next steps"
        className="flex-1 bg-gray-800 border border-gray-700 rounded-lg text-gray-200 text-sm p-4 resize-none focus:outline-none focus:border-indigo-500 font-mono leading-relaxed"
      />

      <div className="mt-2 text-xs text-gray-600 text-right">
        {content.length} chars · 
        {' '}{onlineUsers.length} investigator{onlineUsers.length !== 1 ? 's' : ''} online
      </div>
    </div>
  );
}