import { logout, logoutAll } from "@/features/auth/state/authThunk";
import { useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import {
  abortActiveStream,
  deleteChatSession,
  fetchConversation,
  fetchConversations,
  removeConversationDocument,
  renameChatSession,
  sendChatMessage,
  uploadConversationDocument,
} from "../state/sessionThunk";
import {
  clearChatError,
  createLocalSession,
  localSessionRemoved,
  setActiveSession,
} from "../state/sessionSlice";
import { generateId } from "@/shared/utils/utils";

export let useChat = () => {
  let dispatch = useDispatch();
  let navigate = useNavigate();

  const handleLogout = async () => {
    abortActiveStream();
    await dispatch(logout());
    navigate("/");
  };

  const handleLogoutAll = async () => {
    abortActiveStream();
    await dispatch(logoutAll());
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
    const existingEmpty = sessions.find(
      (item) =>
        item.isLocal &&
        (!item.messages || item.messages.length === 0) &&
        (!item.documents || item.documents.length === 0),
    );
    if (existingEmpty) {
      dispatch(setActiveSession(existingEmpty.id));
      return existingEmpty;
    }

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
        generateImage: options.generateImage,
        generatePdf: options.generatePdf,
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

  const stopGeneration = () => {
    abortActiveStream();
  };

  const regenerateLastResponse = (options = {}) => {
    if (!activeSession?.id || activeSession.isLocal) return Promise.resolve();
    return dispatch(
      sendChatMessage({
        message: "",
        conversationId: activeSession.id,
        webSearch: options.webSearch,
        generateImage: options.generateImage,
        generatePdf: options.generatePdf,
        regenerate: true,
      }),
    ).unwrap();
  };

  const renameSession = (conversationId, title) => {
    return dispatch(renameChatSession({ conversationId, title })).unwrap();
  };

  const deleteSession = (session) => {
    if (session.isLocal) {
      dispatch(localSessionRemoved(session.id));
      return Promise.resolve();
    }
    return dispatch(deleteChatSession(session.id)).unwrap();
  };

  return {
    handleLogout,
    handleLogoutAll,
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
    stopGeneration,
    regenerateLastResponse,
    renameSession,
    deleteSession,
    uploadDocument,
    removeDocument,
    sessions
  };
};
