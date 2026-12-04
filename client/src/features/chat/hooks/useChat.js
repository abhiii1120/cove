import { logout } from "@/features/auth/state/authThunk";
import { useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import {
  fetchConversation,
  fetchConversations,
  removeConversationDocument,
  sendChatMessage,
  uploadConversationDocument,
} from "../state/sessionThunk";
import {
  clearChatError,
  createLocalSession,
  setActiveSession,
} from "../state/sessionSlice";
import { generateId } from "@/shared/utils/utils";

export let useChat = () => {
  let dispatch = useDispatch();
  let navigate = useNavigate();

  const handleLogout = async () => {
    await dispatch(logout());
    navigate("/");
  };

  const {
    sessions,
    activeSessionId,
    listStatus,
    detailStatus,
    sendStatus,
    uploadStatus,
    error,
  } = useSelector((state) => state.chatSession);

  useEffect(() => {
    dispatch(fetchConversations());
  }, [dispatch]);

  const activeSession = useMemo(
    () => sessions.find((item) => item.id === activeSessionId) || null,
    [sessions, activeSessionId],
  );


  const createSession = (title = "New Chat") => {
    const session = {
      id: generateId(),
      title,
      createdAt: new Date().toISOString(),
      messages: [],
      isLocal: true,
    };
    dispatch(createLocalSession(session));
    return session;
  };

  const setActive = (id) => {
    dispatch(setActiveSession(id));
    dispatch(fetchConversation(id));
  };

  const sendMessage = (message, options = {}) =>
    dispatch(
      sendChatMessage({
        message,
        conversationId: activeSession?.isLocal ? undefined : activeSession?.id,
        localSessionId: activeSession?.isLocal ? activeSession.id : undefined,
        images: options.images,
        webSearch: options.webSearch,
      }),
    ).unwrap();

  const clearError = () => {
    dispatch(clearChatError());
  };

  const uploadDocument = (file) =>
    dispatch(
      uploadConversationDocument({
        file,
        conversationId: activeSession?.isLocal ? undefined : activeSession?.id,
        localSessionId: activeSession?.isLocal ? activeSession.id : undefined,
      }),
    ).unwrap();

  const removeDocument = (documentId) => {
    if (!activeSession?.id || activeSession.isLocal) return Promise.resolve();
    return dispatch(
      removeConversationDocument({
        documentId,
        conversationId: activeSession.id,
      }),
    ).unwrap();
  };

  return {
    handleLogout,
    activeSession,
    activeSessionId,
    listStatus,
    sendStatus,
    uploadStatus,
    activeSessionStatus : activeSessionId ? detailStatus[activeSessionId]:null,
    error,
    clearError,
    createSession,
    setActive,
    sendMessage,
    uploadDocument,
    removeDocument,
    sessions
  };
};
