import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSocket } from '../context/SocketContext';

export function useLiveEvidence(caseId) {
  const { socket } = useSocket();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!socket) return;

    const handleUpdate = ({ action, evidence }) => {
      // Invalidate evidence list → React Query refetches automatically
      queryClient.invalidateQueries({ queryKey: ["evidence", caseId] });
      queryClient.invalidateQueries({ queryKey: ["evidenceTags", caseId] });
      // Also invalidate graph if needed, as evidence changes might affect it
      queryClient.invalidateQueries({ queryKey: ["graph", caseId] });
    };

    socket.on('evidence:update', handleUpdate);
    return () => socket.off('evidence:update', handleUpdate);
  }, [socket, caseId, queryClient]);
}