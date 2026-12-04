export type ImageAttachment = {
  dataUrl: string;
  mimeType: string;
  name?: string | null;
};

export type RequestMessage = {
  message?: string;
  conversationId?: string;
  webSearch?: boolean;
  regenerate?: boolean;
  images?: ImageAttachment[];
};

export type DocumentSource = {
  documentId: string;
  fileName: string;
  pageNumber?: number | null;
  chunkIndex: number;
  score: number;
  snippet: string;
};

export type Message = {
  author: "user" | "ai" | "tool";
  content: string;
  conversation: string;
  toolCalls?: {
    arguments?: Record<string, unknown>;
    id?: string | null;
    name?: string | null;
  }[];
  toolCallId?: string | null;
  sources?: DocumentSource[];
  images?: ImageAttachment[];
};

export type MongoMessage = Message & {
  _id: string;
  createdAt: Date;
  updatedAt: Date;
};
