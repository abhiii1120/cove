export type RequestMessage = {
  message: string;
  conversationId?: string;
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
};

export type MongoMessage = Message & {
  _id: string;
  createdAt: Date;
  updatedAt: Date;
};
