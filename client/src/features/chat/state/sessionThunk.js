import { generateId, parseError } from "@/shared/utils/utils";
import { createAsyncThunk } from "@reduxjs/toolkit";
import { tokenUsageUpdated } from "@/features/auth/state/authSlice";
import { chatService } from "../service/chatService";
import {
  sessionTitleUpdated,
  streamChunkAppended,
  streamImagesAttached,
  streamOptimisticStarted,
  streamPdfsAttached,
  streamSourcesAttached,
  streamStarted,
  streamFinished,
} from "./sessionSlice";

let activeStreamController = null;

export function abortActiveStream() {
  if (activeStreamController) {
    activeStreamController.abort();
    activeStreamController = null;
  }
}

export const fetchConversations = createAsyncThunk(
  "chatSession/fetchConversations",
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await chatService.listConversations();
      return data.conversations;
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
  {
    condition: (_, { getState }) =>
      getState().chatSession.listStatus !== "loading",
  },
);

export const fetchConversation = createAsyncThunk(
  "chatSession/fetchConversation",
  async (conversationId, { rejectWithValue }) => {
    try {
      const { data } = await chatService.getConversation(conversationId);
      return data.conversation;
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
  {
    condition: (conversationId, { getState }) => {
      const { sessions, detailStatus } = getState().chatSession;
      const conversation = sessions.find((item) => item.id === conversationId);
      return (
        conversation?.messages === undefined &&
        detailStatus[conversationId] !== "loading"
      );
    },
  },
);


export const sendChatMessage = createAsyncThunk(
  "chatSession/sendChatMessage",
  async (
    {
      message,
      conversationId,
      localSessionId,
      images = [],
      webSearch = false,
      generateImage = false,
      generatePdf = false,
      regenerate = false,
    },
    { dispatch, rejectWithValue },
  ) => {
    const now = new Date().toISOString();
    const displayText =
      message?.trim() ||
      (generateImage
        ? "Generate a creative image."
        : generatePdf
          ? "Create a PDF summary of our conversation."
          : "Analyze the attached image(s).");
    const userMessage = {
      id: generateId(),
      author: "user",
      content: displayText,
      ...(images.length ? { images } : {}),
      createdAt: now,
    };
    const aiMessageId = generateId();
    const aiMessage = {
      id: aiMessageId,
      author: "ai",
      content: "",
      createdAt: now,
      isStreaming: true,
    };

    const isTempSession = !conversationId && !localSessionId;
    const optimisticSessionId = conversationId || localSessionId || generateId();

    dispatch(
      streamOptimisticStarted({
        sessionId: optimisticSessionId,
        title: displayText.slice(0, 30) || "New chat",
        userMessage,
        aiMessage,
        isTempSession,
        regenerate,
      }),
    );

    const controller = new AbortController();
    activeStreamController = controller;

    try {
      await chatService.sendMessageStream(message, conversationId, {
        images,
        webSearch,
        generateImage,
        generatePdf,
        regenerate,
        signal: controller.signal,
        onStart: ({ conversationId: serverConversationId, title }) => {
          if (!serverConversationId) {
            throw new Error("Conversation ID is missing from the response");
          }
          dispatch(
            streamStarted({
              conversationId: serverConversationId,
              optimisticSessionId,
              title,
            }),
          );
        },
        onChunk: (text) => {
          dispatch(streamChunkAppended({ aiMessageId, text: String(text) }));
        },
        onTitle: ({ conversationId: targetId, title }) => {
          if (targetId && title) {
            dispatch(sessionTitleUpdated({ conversationId: targetId, title }));
          }
        },
        onSources: (sources) => {
          dispatch(streamSourcesAttached({ aiMessageId, sources }));
        },
        onImages: (generatedImages) => {
          dispatch(
            streamImagesAttached({ aiMessageId, images: generatedImages }),
          );
        },
        onPdf: (pdfs) => {
          dispatch(streamPdfsAttached({ aiMessageId, pdfs }));
        },
        onUsage: (usage) => {
          dispatch(tokenUsageUpdated(usage));
        },
      });

      dispatch(
        streamFinished({
          aiMessageId,
        }),
      );
      return { aborted: false };
    } catch (error) {
      if (error?.name === "AbortError" || controller.signal.aborted) {
        dispatch(streamFinished({ aiMessageId }));
        return { aborted: true };
      }
      return rejectWithValue({
        message: parseError(error),
        userMessageId: userMessage.id,
        aiMessageId,
      });
    } finally {
      if (activeStreamController === controller) {
        activeStreamController = null;
      }
    }
  },
  {
    condition: (_, { getState }) =>
      getState().chatSession.sendStatus !== "loading",
  },
);

export const renameChatSession = createAsyncThunk(
  "chatSession/rename",
  async ({ conversationId, title }, { rejectWithValue }) => {
    try {
      const { data } = await chatService.renameConversation(
        conversationId,
        title,
      );
      return data.conversation;
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);

export const deleteChatSession = createAsyncThunk(
  "chatSession/delete",
  async (conversationId, { rejectWithValue }) => {
    try {
      await chatService.deleteConversation(conversationId);
      return conversationId;
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);

export const uploadConversationDocument = createAsyncThunk(
  "chatSession/uploadDocument",
  async ({ file, conversationId, localSessionId }, { rejectWithValue }) => {
    try {
      const { data } = await chatService.uploadDocument(file, conversationId);
      return { ...data, localSessionId };
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);

export const removeConversationDocument = createAsyncThunk(
  "chatSession/removeDocument",
  async ({ documentId, conversationId }, { rejectWithValue }) => {
    try {
      await chatService.deleteDocument(documentId);
      return { documentId, conversationId };
    } catch (error) {
      return rejectWithValue(parseError(error));
    }
  },
);
