import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { api, getAccessToken } from '../lib/api';

const ChatContext = createContext(null);
const API_ORIGIN = (import.meta.env.VITE_API_URL || `http://${window.location.hostname}:4000/api/v1`).replace(/\/api\/v1$/, '');

export function ChatProvider({ children }) {
  const { currentUser, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [socket, setSocket] = useState(null);
  const [typingUsers, setTypingUsers] = useState([]);
  const [presence, setPresence] = useState({});
  const conversationsQuery = useQuery({ queryKey: ['conversations'], queryFn: () => api.get('/chat/conversations'), enabled: isAuthenticated, refetchInterval: false });
  const conversations = useMemo(() => (conversationsQuery.data?.items || []).map((item) => ({ ...item, participantId: item.participant?.id, participant: { ...item.participant, isOnline: !!presence[item.participant?.id], lastSeen: presence[item.participant?.id] ? 'Online' : 'Offline' }, messages: [] })), [conversationsQuery.data, presence]);
  const activeConversation = conversations.find((item) => item.id === activeConversationId) || null;
  const messagesQuery = useQuery({ queryKey: ['messages', activeConversationId], queryFn: () => api.get(`/chat/conversations/${activeConversationId}/messages`), enabled: !!activeConversationId && isAuthenticated });
  const messages = (messagesQuery.data?.items || []).map((message) => ({ ...message, senderId: message.senderId === currentUser?.id ? 'current_user' : message.senderId, timestamp: new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), status: message.senderId === currentUser?.id ? (message.readBy?.length > 1 ? 'read' : 'sent') : 'delivered' }));

  useEffect(() => {
    const token = getAccessToken();
    if (!isAuthenticated || !token) return;
    const client = io(API_ORIGIN, { auth: { token }, transports: ['websocket', 'polling'] });
    setSocket(client);
    client.on('message:new', (message) => {
      queryClient.setQueryData(['messages', message.conversationId], (previous) => ({ items: [...(previous?.items || []).filter((item) => item.id !== message.id), message] }));
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    });
    client.on('typing:update', ({ userId, typing }) => setTypingUsers((previous) => typing ? [...new Set([...previous, userId])] : previous.filter((id) => id !== userId)));
    client.on('presence:update', ({ userId, online }) => setPresence((previous) => ({ ...previous, [userId]: online })));
    client.on('message:read', ({ conversationId }) => queryClient.invalidateQueries({ queryKey: ['messages', conversationId] }));
    return () => { client.disconnect(); setSocket(null); };
  }, [isAuthenticated, currentUser?.id, queryClient]);

  useEffect(() => { if (socket && activeConversationId) socket.emit('conversation:join', { conversationId: activeConversationId }); }, [socket, activeConversationId]);
  useEffect(() => {
    if (!socket || !activeConversationId) return;
    const messageIds = (messagesQuery.data?.items || []).filter((message) => message.senderId !== currentUser?.id).map((message) => message.id);
    if (messageIds.length) socket.emit('message:read', { conversationId: activeConversationId, messageIds });
  }, [socket, activeConversationId, messagesQuery.data, currentUser?.id]);

  const selectConversation = (conversationId) => { setActiveConversationId(conversationId); };
  const sendMessage = (conversationId, text, imageUrl) => new Promise((resolve, reject) => {
    if (!socket?.connected) { reject(new Error('Chat server is offline.')); return; }
    socket.emit('message:send', { conversationId, text, imageUrl }, (result) => result?.error ? reject(new Error(result.error)) : resolve(result?.message));
  });
  const setTyping = (conversationId, typing) => socket?.emit('typing:update', { conversationId, typing });
  const markAsRead = (conversationId) => {
    const ids = (messagesQuery.data?.items || []).filter((message) => message.senderId !== currentUser?.id).map((message) => message.id);
    if (ids.length) socket?.emit('message:read', { conversationId, messageIds: ids });
  };
  const createGroupConversation = async (listingId, participantIds) => {
    const result = await api.post('/chat/groups', { listingId, participantIds });
    await queryClient.invalidateQueries({ queryKey: ['conversations'] });
    setActiveConversationId(result.conversation.id);
    return result.conversation;
  };
  const getShortlist = (conversationId) => api.get(`/chat/conversations/${conversationId}/shortlist`);
  const createShortlist = (conversationId) => api.post(`/chat/conversations/${conversationId}/shortlist`);
  const updateShortlist = (shortlistId, values) => api.patch(`/chat/shortlists/${shortlistId}`, values);
  const confirmMoveIn = (shortlistId) => api.post(`/chat/shortlists/${shortlistId}/confirm`);
  const removeConversation = (participantId) => queryClient.invalidateQueries({ queryKey: ['conversations'], refetchType: 'active' });

  const active = activeConversation ? { ...activeConversation, messages: activeConversationId === activeConversation.id ? messages : [] } : null;
  const value = { conversations, activeConversationId, activeConversation: active, isTyping: typingUsers.some((id) => id !== currentUser?.id), isLoading: conversationsQuery.isLoading, error: conversationsQuery.error?.message, selectConversation, sendMessage, setTyping, markAsRead, removeConversation, createGroupConversation, getShortlist, createShortlist, updateShortlist, confirmMoveIn };
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat must be used within a ChatProvider');
  return context;
}

export default ChatContext;
