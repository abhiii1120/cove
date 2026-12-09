import {
  getAccessToken,
  httpClient,
  setAccessToken,
} from "@/shared/service/httpClient";

async function postConversationStream(body, signal) {
  const sendRequest = (token) =>
    fetch("/api/v1/chat/conversation", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });

  let res;
  try {
    res = await sendRequest(getAccessToken());
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new Error(
      "Unable to reach the server. Please check your connection and try again.",
      { cause: err },
    );
  }

  if (res.status === 401) {
    try {
      const { data } = await httpClient.post(
        "/auth/refresh",
        {},
        { skipAuthRefresh: true },
      );
      if (data?.accessToken) {
        setAccessToken(data.accessToken);
        res = await sendRequest(data.accessToken);
      }
    } catch {
      setAccessToken(null);
    }
  }

  return res;
}

export const chatService = {
  listConversations() {
    return httpClient.get("/chat/conversations");
  },
  getConversation(conversationId) {
    return httpClient.get(`/chat/conversations/${conversationId}`);
  },
  renameConversation(conversationId, title) {
    return httpClient.patch(`/chat/conversations/${conversationId}`, { title });
  },
  deleteConversation(conversationId) {
    return httpClient.delete(`/chat/conversations/${conversationId}`);
  },
  uploadDocument(file, conversationId) {
    const formData = new FormData();
    formData.append("file", file);
    if (conversationId) {
      formData.append("conversationId", conversationId);
    }
    return httpClient.post("/chat/documents", formData, {
      headers: { "Content-Type": undefined },
    });
  },
  deleteDocument(documentId) {
    return httpClient.delete(`/chat/documents/${documentId}`);
  },
  async downloadPdf({ title, content, fileName }) {
    const res = await httpClient.post(
      "/chat/pdf",
      { title, content, fileName },
      { responseType: "blob" },
    );
    const blob = new Blob([res.data], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      fileName ||
      `${(title || "cove-document")
        .trim()
        .replace(/[^a-zA-Z0-9\s-_]/g, "")
        .replace(/\s+/g, "_")
        .slice(0, 60) || "cove-document"}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  async sendMessageStream(
    message,
    conversationId,
    {
      onStart,
      onChunk,
      onTitle,
      onSources,
      onImages,
      onPdf,
      onUsage,
      images,
      webSearch,
      generateImage,
      generatePdf,
      regenerate,
      signal,
    } = {},
  ) {
    const res = await postConversationStream(
      {
        message,
        ...(conversationId ? { conversationId } : {}),
        ...(images?.length ? { images } : {}),
        ...(webSearch ? { webSearch: true } : {}),
        ...(generateImage ? { generateImage: true } : {}),
        ...(generatePdf ? { generatePdf: true } : {}),
        ...(regenerate ? { regenerate: true } : {}),
      },
      signal,
    );

    if (!res.ok || !res.body) {
      let errorMessage =
        res.status === 401
          ? "Your session has expired. Please sign in again."
          : "Unable to send message. Please try again.";
      try {
        const data = await res.json();
        errorMessage = data?.message || errorMessage;
      } catch {
        if (res.statusText) errorMessage = res.statusText;
      }
      throw new Error(errorMessage);
    }

    const serverConversationId = res.headers.get("X-Conversation-Id");
    const title = decodeURIComponent(
      res.headers.get("X-Conversation-Title") || "New Chat",
    );
    onStart?.({ conversationId: serverConversationId, title });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let content = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || "";

      for (const event of events) {
        const lines = event.split(/\r?\n/);
        let eventType = "message";
        const dataLines = [];

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (line.startsWith("event:")) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trimStart());
          }
        }

        if (!dataLines.length) continue;
        const rawData = dataLines.join("\n");

        if (eventType === "error") {
          let errMsg = "Failed while generating the AI response.";
          try {
            const parsed = JSON.parse(rawData);
            if (parsed?.message) errMsg = parsed.message;
          } catch {
            if (rawData) errMsg = rawData;
          }
          throw new Error(errMsg);
        }

        if (eventType === "title") {
          try {
            const parsed = JSON.parse(rawData);
            if (parsed?.title) onTitle?.(parsed);
          } catch {
            // ignore malformed title event
          }
          continue;
        }

        if (eventType === "sources") {
          try {
            const parsed = JSON.parse(rawData);
            if (Array.isArray(parsed)) onSources?.(parsed);
          } catch {
            // ignore malformed sources event
          }
          continue;
        }

        if (eventType === "images") {
          try {
            const parsed = JSON.parse(rawData);
            if (Array.isArray(parsed)) onImages?.(parsed);
          } catch {
            // ignore malformed images event
          }
          continue;
        }

        if (eventType === "pdf") {
          try {
            const parsed = JSON.parse(rawData);
            if (Array.isArray(parsed)) onPdf?.(parsed);
          } catch {
            // ignore malformed pdf event
          }
          continue;
        }

        if (eventType === "usage") {
          try {
            const parsed = JSON.parse(rawData);
            if (parsed && typeof parsed.used === "number") onUsage?.(parsed);
          } catch {
            // ignore malformed usage event
          }
          continue;
        }

        if (rawData === "[DONE]") {
          continue;
        }

        let text;
        try {
          text = JSON.parse(rawData);
        } catch {
          text = rawData;
        }

        if (typeof text === "string") {
          content += text;
          onChunk?.(text);
        }
      }
    }

    return { conversationId: serverConversationId, title, content };
  },
};
