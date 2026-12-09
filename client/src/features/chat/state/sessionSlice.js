import { createSlice } from "@reduxjs/toolkit";
import {
  deleteChatSession,
  fetchConversation,
  fetchConversations,
  removeConversationDocument,
  renameChatSession,
  sendChatMessage,
  uploadConversationDocument,
} from "./sessionThunk";

let initialState = {
  activeSessionId: null, //which conversation is open right now
  sessions: [], // conversation objects - metadata and messages once loaded
  listStatus: "idle", // status of fetchConversations
  detailStatus: {}, // per-conversation-id status map for fetchConversations
  sendStatus: "idle", // status of sendChatMessage
  uploadStatus: "idle", // status of uploadConversationDocument
  error: null,
};

const sessionSlice = createSlice({
  name: "chatSession",
  initialState,
  reducers: {
    setSessions(state, action) {
      state.sessions = action.payload;
    },
    createLocalSession(state, action) {
      const existingEmpty = state.sessions.find(
        (item) =>
          item.isLocal &&
          (!item.messages || item.messages.length === 0) &&
          (!item.documents || item.documents.length === 0),
      );
      if (existingEmpty) {
        state.activeSessionId = existingEmpty.id;
        return;
      }
      state.sessions.unshift(action.payload);
      state.activeSessionId = action.payload.id;
    },
    setActiveSession(state, action) {
      state.activeSessionId = action.payload;
    },
    streamOptimisticStarted(state, action) {
      const {
        sessionId,
        title,
        userMessage,
        aiMessage,
        isTempSession,
        regenerate,
      } = action.payload;
      const existing = state.sessions.find((item) => item.id === sessionId);

      if (existing) {
        let baseMessages = existing.messages || [];
        if (regenerate) {
          let lastUserIdx = -1;
          for (let i = baseMessages.length - 1; i >= 0; i--) {
            if (baseMessages[i].author === "user") {
              lastUserIdx = i;
              break;
            }
          }
          if (lastUserIdx >= 0) {
            baseMessages = baseMessages.slice(0, lastUserIdx + 1);
          }
          existing.messages = [...baseMessages, aiMessage];
        } else {
          existing.messages = [...baseMessages, userMessage, aiMessage];
        }
        existing.updatedAt = aiMessage.createdAt;
      } else {
        state.sessions.unshift({
          id: sessionId,
          title: title || "New chat",
          createdAt: userMessage.createdAt,
          updatedAt: aiMessage.createdAt,
          messages: [userMessage, aiMessage],
          isLocal: true,
          isTempSession: Boolean(isTempSession),
        });
      }

      state.activeSessionId = sessionId;
      state.detailStatus[sessionId] = "succeeded";
    },
    streamStarted(state, action) {
      const { conversationId, optimisticSessionId, title } = action.payload;
      const serverSession = state.sessions.find(
        (item) => item.id === conversationId,
      );

      if (serverSession) {
        serverSession.title = title || serverSession.title;
        serverSession.isLocal = false;
        delete serverSession.isTempSession;
      } else if (optimisticSessionId) {
        const optIndex = state.sessions.findIndex(
          (item) => item.id === optimisticSessionId,
        );
        if (optIndex >= 0) {
          const optSession = state.sessions[optIndex];
          optSession.id = conversationId;
          optSession.title = title || optSession.title;
          optSession.isLocal = false;
          delete optSession.isTempSession;
          delete state.detailStatus[optimisticSessionId];
        }
      }

      state.activeSessionId = conversationId;
      state.detailStatus[conversationId] = "succeeded";
    },
    streamChunkAppended(state, action) {
      const { aiMessageId, text } = action.payload;
      const session = state.sessions.find(
        (item) => item.id === state.activeSessionId,
      );
      const aiMessage = session?.messages?.find(
        (item) => item.id === aiMessageId,
      );
      if (aiMessage) {
        aiMessage.content += text;
      }
    },
    streamSourcesAttached(state, action) {
      const { aiMessageId, sources } = action.payload;
      const session = state.sessions.find(
        (item) => item.id === state.activeSessionId,
      );
      const aiMessage = session?.messages?.find(
        (item) => item.id === aiMessageId,
      );
      if (aiMessage) {
        aiMessage.sources = sources;
      }
    },
    streamImagesAttached(state, action) {
      const { aiMessageId, images } = action.payload;
      const session = state.sessions.find(
        (item) => item.id === state.activeSessionId,
      );
      const aiMessage = session?.messages?.find(
        (item) => item.id === aiMessageId,
      );
      if (aiMessage) {
        aiMessage.images = images;
      }
    },
    streamPdfsAttached(state, action) {
      const { aiMessageId, pdfs } = action.payload;
      const session = state.sessions.find(
        (item) => item.id === state.activeSessionId,
      );
      const aiMessage = session?.messages?.find(
        (item) => item.id === aiMessageId,
      );
      if (aiMessage) {
        aiMessage.pdfs = pdfs;
      }
    },
    clearSessions() {
      return { ...initialState };
    },
    clearChatError(state) {
      state.error = null;
    },
    sessionTitleUpdated(state, action) {
      const { conversationId, title } = action.payload;
      const session = state.sessions.find((item) => item.id === conversationId);
      if (session && title) {
        session.title = title;
      }
    },
    localSessionRemoved(state, action) {
      const sessionId = action.payload;
      state.sessions = state.sessions.filter((item) => item.id !== sessionId);
      if (state.activeSessionId === sessionId) {
        state.activeSessionId = null;
      }
    },
    streamFinished(state, action) {
      const { aiMessageId } = action.payload;

      for (const session of state.sessions) {
        const aiMessage = session.messages?.find(
          (message) => message.id === aiMessageId,
        );

        if (aiMessage) {
          aiMessage.isStreaming = false;
          break;
        }
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchConversations.pending, (state) => {
        ((state.listStatus = "loading"), (state.error = null));
      })
      .addCase(fetchConversations.fulfilled, (state, action) => {
        state.listStatus = "succeeded";
        const localSessions = state.sessions.filter((item) => item.isLocal);
        const serverSessions = action.payload.map((conversation) => {
          const cached = state.sessions.find(
            (item) => item.id === conversation.id,
          );
          return cached?.messages
            ? { ...conversation, messages: cached.messages }
            : conversation;
        });
        state.sessions = [...localSessions, ...serverSessions];
      })
      .addCase(fetchConversations.rejected, (state, action) => {
        state.listStatus = "failed";
        state.error = action.payload || action.error.message;
      })
      .addCase(fetchConversation.pending, (state, action) => {
        state.detailStatus[action.meta.arg] = "loading";
        state.error = null;
      })
      .addCase(fetchConversation.fulfilled, (state, action) => {
        state.detailStatus[action.payload.id] = "succeeded";
        const index = state.sessions.findIndex(
          (item) => item.id === action.payload.id,
        );
        if (index >= 0) {
          state.sessions[index] = action.payload;
        } else {
          state.sessions.unshift(action.payload);
        }
      })
      .addCase(fetchConversation.rejected, (state, action) => {
        state.detailStatus[action.meta.arg] = "failed";
        state.error = action.payload || action.error.message;
      })
      .addCase(sendChatMessage.pending, (state) => {
        state.sendStatus = "loading";
        state.error = null;
      })
      .addCase(sendChatMessage.fulfilled, (state, action) => {
        state.sendStatus = "succeeded";
        if (action.payload?.aborted) {
          const session = state.sessions.find(
            (item) => item.id === state.activeSessionId,
          );
          if (session?.messages) {
            session.messages = session.messages
              .map((msg) =>
                msg.isStreaming ? { ...msg, isStreaming: false } : msg,
              )
              .filter((msg) => !(msg.author === "ai" && msg.content === ""));
          }
        }
      })
      .addCase(sendChatMessage.rejected, (state, action) => {
        state.sendStatus = "failed";
        state.error =
          action.payload?.message ||
          (typeof action.payload === "string"
            ? action.payload
            : action.error.message);

        const failedAiId = action.payload?.aiMessageId;
        const failedUserId = action.payload?.userMessageId;
        const session = state.sessions.find(
          (item) => item.id === state.activeSessionId,
        );

        if (session?.messages) {
          const aiMsg = session.messages.find((m) =>
            failedAiId ? m.id === failedAiId : m.isStreaming,
          );
          const hadNoAiContent = aiMsg && aiMsg.content === "";

          session.messages = session.messages
            .map((msg) =>
              msg.isStreaming ? { ...msg, isStreaming: false } : msg,
            )
            .filter((msg) => {
              if (msg.author === "ai" && msg.content === "") return false;
              if (hadNoAiContent && failedUserId && msg.id === failedUserId) {
                return false;
              }
              return true;
            });

          if (session.isTempSession && session.messages.length === 0) {
            state.sessions = state.sessions.filter(
              (item) => item.id !== session.id,
            );
            state.activeSessionId = null;
          }
        }
      })
      .addCase(uploadConversationDocument.pending, (state) => {
        state.uploadStatus = "loading";
        state.error = null;
      })
      .addCase(uploadConversationDocument.fulfilled, (state, action) => {
        state.uploadStatus = "succeeded";
        const { conversationId, title, document, localSessionId } =
          action.payload;
        const existing = state.sessions.find(
          (item) => item.id === conversationId,
        );

        if (existing) {
          existing.documents = [...(existing.documents || []), document];
        } else if (localSessionId) {
          const localIndex = state.sessions.findIndex(
            (item) => item.id === localSessionId,
          );
          if (localIndex >= 0) {
            const local = state.sessions[localIndex];
            local.id = conversationId;
            if (!local.messages?.length) {
              local.title = title || local.title;
            }
            local.isLocal = false;
            local.documents = [...(local.documents || []), document];
          } else {
            state.sessions.unshift({
              id: conversationId,
              title,
              createdAt: document.createdAt,
              updatedAt: document.createdAt,
              messages: [],
              documents: [document],
            });
          }
        } else {
          state.sessions.unshift({
            id: conversationId,
            title,
            createdAt: document.createdAt,
            updatedAt: document.createdAt,
            messages: [],
            documents: [document],
          });
        }

        state.activeSessionId = conversationId;
        state.detailStatus[conversationId] = "succeeded";
      })
      .addCase(uploadConversationDocument.rejected, (state, action) => {
        state.uploadStatus = "failed";
        state.error = action.payload || action.error.message;
      })
      .addCase(removeConversationDocument.fulfilled, (state, action) => {
        const { conversationId, documentId } = action.payload;
        const session = state.sessions.find(
          (item) => item.id === conversationId,
        );
        if (session?.documents) {
          session.documents = session.documents.filter(
            (doc) => doc.id !== documentId,
          );
        }
      })
      .addCase(removeConversationDocument.rejected, (state, action) => {
        state.error = action.payload || action.error.message;
      })
      .addCase(renameChatSession.fulfilled, (state, action) => {
        const { id, title, updatedAt } = action.payload;
        const session = state.sessions.find((item) => item.id === id);
        if (session) {
          session.title = title;
          if (updatedAt) session.updatedAt = updatedAt;
        }
      })
      .addCase(renameChatSession.rejected, (state, action) => {
        state.error = action.payload || action.error.message;
      })
      .addCase(deleteChatSession.fulfilled, (state, action) => {
        const deletedId = action.payload;
        state.sessions = state.sessions.filter((item) => item.id !== deletedId);
        if (state.activeSessionId === deletedId) {
          state.activeSessionId = null;
        }
      })
      .addCase(deleteChatSession.rejected, (state, action) => {
        state.error = action.payload || action.error.message;
      });
  },
});

export const {
  setSessions,
  createLocalSession,
  setActiveSession,
  streamOptimisticStarted,
  streamSourcesAttached,
  streamImagesAttached,
  streamPdfsAttached,
  streamStarted,
  streamChunkAppended,
  clearSessions,
  clearChatError,
  localSessionRemoved,
  sessionTitleUpdated,
  streamFinished,
} = sessionSlice.actions;

export default sessionSlice.reducer;
