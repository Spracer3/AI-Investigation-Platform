import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth } from '../utils/firebase'; // Corrected import path

const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export function SocketProvider({ caseId, children }) {
  const [user] = useAuthState(auth);
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);

  useEffect(() => {
    if (!user || !caseId) return;

    const socket = io(SOCKET_URL, {
      query: {
        caseId,
        userId: user.uid,
        userName: user.displayName || user.email,
      },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('investigation:join', {
        caseId,
        user: {
          id: user.uid,
          name: user.displayName || user.email,
        },
      });
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('investigation:presence', (users) => {
      setOnlineUsers(users);
    });

    return () => {
      socket.emit('investigation:leave', {
        caseId,
        user: { id: user.uid, name: user.displayName || user.email },
      });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [caseId, user]);

  return (
    <SocketContext.Provider value={{ 
      socket: socketRef.current, 
      connected, 
      onlineUsers,
      currentUser: user
    }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);