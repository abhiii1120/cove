import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { env } from "../config/env.js";
import {
  AIMessage,
  AIMessageChunk,
  createAgent,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from "langchain";
import type { BaseMessage } from "@langchain/core/messages";
import z from "zod";
import type { MongoMessage } from "../types/chat.js";
import {
  deleteMemoryTool,
  getMemoryTool,
  updateMemoryTool,
  getWebResultTool,
} from "./ai/tool.js";
import type { RetrievedChunk } from "./rag.service.js";
import { toFriendlyAiError } from "../utils/errors/formatError.js";

const MAX_CONTEXT_MESSAGES = 20;

const STREAM_RETRY_PATTERN =
  /failed to parse stream|error parsing json response|error reading from the stream|empty ai response/i;

type GenerativeStreamResult = {
  stream: AsyncIterable<unknown>;
  response?: Promise<unknown>;
};

type GenerativeStreamClient = {
  generateContentStream: (
    ...args: unknown[]
  ) => Promise<GenerativeStreamResult>;
  generateContent?: (...args: unknown[]) => Promise<{ response?: unknown }>;
};

function chunkHasOutput(chunk: unknown): boolean {
  if (!chunk || typeof chunk !== "object") return false;
  const candidates = (
    chunk as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            functionCall?: unknown;
            thought?: boolean;
          }>;
        };
      }>;
    }
  ).candidates;
  if (!Array.isArray(candidates)) return false;
  return candidates.some((c) =>
    c.content?.parts?.some(
      (p) =>
        (!p.thought && typeof p.text === "string" && p.text.length > 0) ||
        Boolean(p.functionCall),
    ),
  );
}

/**
 * `@google/generative-ai` tees the HTTP stream into `stream` and `response`,
 * while `@langchain/google-genai` only awaits `stream`. Attach a catch handler
 * to `response` so stream parse/abort errors never become unhandled rejections
 * that crash the Node process, fall back once to non-streaming JSON
 * (`generateContent`) if SSE parsing fails before any output is emitted,
 * and finish gracefully if a trailing EOF parse error happens after output.
 */
function guardGeminiModelStream(
  model: ChatGoogleGenerativeAI,
): ChatGoogleGenerativeAI {
  const internal = model as unknown as { client?: GenerativeStreamClient };
  const client = internal.client;
  if (!client || typeof client.generateContentStream !== "function") {
    return model;
  }

  const originalGenerateContentStream = client.generateContentStream.bind(client);
  const originalGenerateContent =
    typeof client.generateContent === "function"
      ? client.generateContent.bind(client)
      : undefined;

  client.generateContentStream = async (...args: unknown[]) => {
    const result = await originalGenerateContentStream(...args);
    result?.response?.catch(() => undefined);

    if (!result?.stream || !originalGenerateContent) {
      return result;
    }

    const requestSignal = (args[1] as { signal?: AbortSignal } | undefined)
      ?.signal;

    const safeStream = (async function* () {
      let hasEmittedOutput = false;
      try {
        for await (const chunk of result.stream) {
          if (chunkHasOutput(chunk)) {
            hasEmittedOutput = true;
          }
          yield chunk;
        }
      } catch (error) {
        const rawMessage =
          error instanceof Error ? error.message : String(error);

        if (requestSignal?.aborted || !STREAM_RETRY_PATTERN.test(rawMessage)) {
          throw error;
        }

        if (hasEmittedOutput && /failed to parse stream/i.test(rawMessage)) {
          console.warn(
            `Gemini SSE stream ended with trailing parse error after output (${rawMessage}); completing stream cleanly.`,
          );
          return;
        }

        if (!hasEmittedOutput) {
          console.warn(
            `Gemini SSE stream failed before output (${rawMessage}); falling back to non-streaming generateContent.`,
          );
          const fallback = await originalGenerateContent(...args);
          if (fallback?.response) {
            yield fallback.response;
          }
          return;
        }

        throw error;
      }
    })();

    return {
      stream: safeStream,
      response: result.response,
    };
  };
  return model;
}

const fastGeminiModel = guardGeminiModelStream(
  new ChatGoogleGenerativeAI({
    model: env.geminiModel,
    apiKey: env.geminiApiKey,
    thinkingConfig: { thinkingLevel: "LOW" },
  }),
);

const reasoningGeminiModel = guardGeminiModelStream(
  new ChatGoogleGenerativeAI({
    model: env.geminiModel,
    apiKey: env.geminiApiKey,
    thinkingConfig: { thinkingBudget: 1024 },
  }),
);

const agentTools = [
  getMemoryTool,
  updateMemoryTool,
  deleteMemoryTool,
  getWebResultTool,
];

const fastAgent = createAgent({
  model: fastGeminiModel,
  tools: agentTools,
});

const reasoningAgent = createAgent({
  model: reasoningGeminiModel,
  tools: agentTools,
});

const REASONING_PATTERN =
  /```|\b(debug|stack\s*trace|exception|algorithm|time\s*complexity|space\s*complexity|big\s*o|refactor|architecture|system\s*design|trade-?offs?|prove|proof|theorem|equation|calculate|calculus|probability|step\s*by\s*step|compare\s+and\s+contrast|analyze|optimiz(e|ation))\b/i;

const TOOL_NEEDED_PATTERN =
  /\b(latest|today|yesterday|tonight|this\s+week|this\s+month|this\s+year|current(ly)?|news|weather|forecast|price|stock|score|standings|who\s+won|release\s+date|2025|2026|2027|search(\s+the\s+web)?|look\s+up|find\s+online|trending|remember|forget|my\s+name|my\s+goal|my\s+favorite|about\s+me|i\s+am|i'm|i\s+live|i\s+work|i\s+study|update\s+memory)\b/i;

function needsDeepThinking(message: string): boolean {
  return message.length > 350 || REASONING_PATTERN.test(message);
}

function needsAgentTools(message: string): boolean {
  return TOOL_NEEDED_PATTERN.test(message);
}

function buildSystemPrompt(
  userMemory: string | undefined,
  includeToolRules: boolean,
  retrievedChunks: RetrievedChunk[] = [],
  webSearchResult?: string,
): string {
  const memorySection =
    userMemory && userMemory !== "No Context found for the user"
      ? `User memory context: ${userMemory}`
      : "";

  const lines = [
    "You are Cove, a helpful, concise AI assistant.",
    ...(memorySection ? [memorySection] : []),
  ];

  if (retrievedChunks.length > 0) {
    const formattedChunks = retrievedChunks
      .map((chunk) => {
        const label = chunk.pageNumber
          ? `${chunk.fileName}, p. ${chunk.pageNumber}`
          : chunk.fileName;
        return `[Source: ${label}]\n${chunk.content}`;
      })
      .join("\n\n---\n\n");

    lines.push(
      "Document context rules: The user has attached documents to this conversation. Use the excerpts below to answer questions about those documents and cite sources inline like [filename, p. X] (or [filename] when no page number is present). If the answer is not in the excerpts, state that clearly instead of fabricating details.",
      `Retrieved document excerpts:\n${formattedChunks}`,
    );
  }

  if (webSearchResult) {
    lines.push(
      "Live web search results (Web search mode is enabled for this request — ground your response in these live results and cite relevant sources as markdown links [Title](url)):",
      webSearchResult,
    );
  }

  if (includeToolRules) {
    lines.push(
      "Memory rules: Call updateMemory with a concise standalone fact when the user shares a new personal fact, preference, or long-term goal. Call deleteMemory if the user asks you to forget something. Only call getMemory if needed beyond the facts shown above.",
      "Web search rules: Use getWebResult ONLY for real-time, live, or recent information (news, weather, live scores, prices, recent releases, post-cutoff events) or when explicitly asked to search the web. Answer general knowledge, coding concepts, casual chat, and recommendations directly without searching.",
    );
  }

  lines.push(`Current Date: ${new Date().toISOString().split("T")[0]}`);
  return lines.join("\n");
}

function trimRecentMessages(
  messages: MongoMessage[],
  includeToolMessages: boolean,
): MongoMessage[] {
  const filtered = includeToolMessages
    ? messages
    : messages.filter(
        (m) =>
          m.author === "user" ||
          (m.author === "ai" &&
            !(m.toolCalls?.length && m.content === "no content")),
      );

  const sliced = filtered.slice(-MAX_CONTEXT_MESSAGES);
  const firstUserIdx = sliced.findIndex((m) => m.author === "user");
  return firstUserIdx > 0 ? sliced.slice(firstUserIdx) : sliced;
}

function toLangChainMessages(
  messages: MongoMessage[],
  systemPrompt: string,
): BaseMessage[] {
  const converted: BaseMessage[] = [new SystemMessage(systemPrompt)];

  for (const message of messages) {
    if (message.author === "user") {
      if (message.images?.length) {
        converted.push(
          new HumanMessage({
            content: [
              { type: "text", text: message.content },
              ...message.images.map((img) => ({
                type: "image_url",
                image_url: img.dataUrl,
              })),
            ],
          }),
        );
      } else {
        converted.push(new HumanMessage(message.content));
      }
    } else if (message.author === "ai") {
      converted.push(
        new AIMessage({
          content: message.content,
          ...(message.toolCalls?.length
            ? {
                tool_calls: message.toolCalls.map((toolCall) => ({
                  name: toolCall.name || "",
                  args: toolCall.arguments || {},
                  id: toolCall.id || "",
                })),
              }
            : {}),
        }),
      );
    } else {
      converted.push(
        new ToolMessage({
          content: message.content,
          tool_call_id: message.toolCallId || "",
        }),
      );
    }
  }

  return converted;
}

const titleSchema = z.object({
  title: z
    .string()
    .max(30)
    .describe("The title of the conversation, max 30 characters"),
});

export async function getConversationTitle({
  message,
}: {
  message: string;
}): Promise<string> {
  const structuredModel = fastGeminiModel.withStructuredOutput(titleSchema);

  try {
    const response = await structuredModel.invoke([
      new SystemMessage(
        "You are an assistant that generates a concise title for a conversation based on the user's first message.",
      ),
      new HumanMessage(message),
    ]);

    const title = response?.title?.trim();
    return title || message.trim().slice(0, 30) || "New Chat";
  } catch (error) {
    console.error("Failed to generate conversation title:", error);
    throw toFriendlyAiError(error);
  }
}

const pdfDocumentSchema = z.object({
  title: z
    .string()
    .max(100)
    .describe("Concise, clear title for the PDF document"),
  summary: z
    .string()
    .describe(
      "Brief friendly message to show in chat confirming the PDF was created",
    ),
  documentContent: z
    .string()
    .describe(
      "Full well-structured Markdown content for the PDF document, including headings, bullet points, and clear sections",
    ),
});

export type GeneratedPdfContent = {
  title: string;
  summary: string;
  documentContent: string;
  totalTokens: number;
};

/**
 * Generates structured PDF document content from the conversation context
 * (either formatting a previous AI answer or writing a new document).
 */
export async function generatePdfDocumentContent({
  messages,
  userMemory,
  retrievedChunks = [],
  webSearchResult,
}: {
  messages: MongoMessage[];
  userMemory?: string;
  retrievedChunks?: RetrievedChunk[];
  webSearchResult?: string;
}): Promise<GeneratedPdfContent> {
  const systemPrompt = [
    buildSystemPrompt(userMemory, false, retrievedChunks, webSearchResult),
    "PDF Generation Task: The user wants a downloadable PDF document. If they refer to previous information in the conversation (e.g. 'make a pdf of it', 'export that as pdf'), format and organize that information cleanly into `documentContent` using Markdown headings (#, ##), bullet points, and clear paragraphs. If they ask for a new topic, write comprehensive, well-structured Markdown content in `documentContent`. Keep `summary` concise (1-2 sentences) for the chat reply.",
  ].join("\n\n");

  const lcMessages = toLangChainMessages(
    trimRecentMessages(messages, false),
    systemPrompt,
  );
  const structuredModel = fastGeminiModel.withStructuredOutput(pdfDocumentSchema);

  try {
    const response = await structuredModel.invoke(lcMessages);
    const title = response?.title?.trim() || "Cove Document";
    const documentContent = response?.documentContent?.trim() || "";
    const summary =
      response?.summary?.trim() ||
      `I've created **${title}** as a PDF for you.`;

    if (!documentContent) {
      const lastAi = [...messages]
        .reverse()
        .find((m) => m.author === "ai" && m.content.trim().length > 0);
      const fallbackContent =
        lastAi?.content || "No content available for this PDF.";
      return {
        title,
        summary,
        documentContent: fallbackContent,
        totalTokens: estimateFallbackTokens(
          systemPrompt.length + fallbackContent.length,
        ),
      };
    }

    return {
      title,
      summary,
      documentContent,
      totalTokens: estimateFallbackTokens(
        systemPrompt.length + documentContent.length + summary.length,
      ),
    };
  } catch (error) {
    console.error("Failed to generate PDF document content:", error);
    throw toFriendlyAiError(error);
  }
}

export type StreamEvent =
  | { event: "token"; text: string }
  | {
      event: "persist_ai";
      content: string;
      toolCalls: {
        id: string;
        name: string;
        arguments: Record<string, unknown>;
      }[];
    }
  | { event: "persist_tool"; content: string; toolCallId: string }
  | { event: "usage"; totalTokens: number };

function estimateFallbackTokens(chars: number): number {
  return chars > 0 ? Math.max(1, Math.ceil(chars / 4)) : 0;
}

export async function* streamAssistantResponse({
  messages,
  userId,
  userMemory,
  retrievedChunks = [],
  webSearchResult,
  signal,
}: {
  messages: MongoMessage[];
  userId: string;
  userMemory?: string;
  retrievedChunks?: RetrievedChunk[];
  webSearchResult?: string;
  signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  const lastUserMessage =
    [...messages].reverse().find((m) => m.author === "user")?.content ?? "";

  const deepThinking = needsDeepThinking(lastUserMessage);
  const useAgent =
    deepThinking || (!webSearchResult && needsAgentTools(lastUserMessage));
  const systemPrompt = buildSystemPrompt(
    userMemory,
    useAgent,
    retrievedChunks,
    webSearchResult,
  );

  if (!useAgent) {
    const lcMessages = toLangChainMessages(
      trimRecentMessages(messages, false),
      systemPrompt,
    );

    let fullContent = "";
    let totalTokens = 0;
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const stream = await fastGeminiModel.stream(lcMessages);
        for await (const chunk of stream) {
          if (signal?.aborted) break;
          if (chunk.usage_metadata?.total_tokens) {
            totalTokens += chunk.usage_metadata.total_tokens;
          }
          if (chunk.text) {
            fullContent += chunk.text;
            yield { event: "token", text: chunk.text };
          }
        }

        if (!fullContent && !signal?.aborted) {
          throw new Error("Empty AI response");
        }
        break;
      } catch (error) {
        if (
          signal?.aborted ||
          (error instanceof Error && error.name === "AbortError")
        ) {
          if (fullContent) {
            yield {
              event: "persist_ai",
              content: fullContent,
              toolCalls: [],
            };
            const billed =
              totalTokens ||
              estimateFallbackTokens(
                systemPrompt.length + lastUserMessage.length + fullContent.length,
              );
            if (billed > 0) {
              yield { event: "usage", totalTokens: billed };
            }
          }
          return;
        }

        const rawMessage = error instanceof Error ? error.message : String(error);
        const canRetry =
          attempt < maxAttempts &&
          !fullContent &&
          STREAM_RETRY_PATTERN.test(rawMessage);
        if (canRetry) {
          console.warn(
            `Retrying direct AI stream after transient error (attempt ${attempt}): ${rawMessage}`,
          );
          continue;
        }

        console.error("Failed during direct AI stream:", error);
        throw toFriendlyAiError(error);
      }
    }

    if (fullContent) {
      yield {
        event: "persist_ai",
        content: fullContent,
        toolCalls: [],
      };
      const billed =
        totalTokens ||
        estimateFallbackTokens(
          systemPrompt.length + lastUserMessage.length + fullContent.length,
        );
      if (billed > 0) {
        yield { event: "usage", totalTokens: billed };
      }
    }
    return;
  }

  const agent = deepThinking ? reasoningAgent : fastAgent;
  const lcMessages = toLangChainMessages(
    trimRecentMessages(messages, true),
    systemPrompt,
  );

  let stream;
  try {
    stream = await agent.stream(
      { messages: lcMessages },
      {
        streamMode: ["messages", "values"],
        configurable: { userId },
      },
    );
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      return;
    }
    console.error("Failed to start AI agent stream:", error);
    throw toFriendlyAiError(error);
  }

  let agentTokens = 0;
  let agentTextChars = 0;

  try {
    for await (const [mode, data] of stream) {
      if (signal?.aborted) break;
      if (mode === "messages") {
        const [token] = data;
        if (token.getType() === "ai") {
          const usageMeta = (
            token as { usage_metadata?: { total_tokens?: number } }
          ).usage_metadata;
          if (typeof usageMeta?.total_tokens === "number") {
            agentTokens += usageMeta.total_tokens;
          }
          if (token.text) {
            agentTextChars += token.text.length;
            yield { event: "token", text: token.text };
          }
        }
      } else if (mode === "values") {
        const currentStateMessages = data.messages as (
          | HumanMessage
          | AIMessage
          | ToolMessage
        )[];
        const newMessage = currentStateMessages.at(-1);

        if (
          newMessage instanceof AIMessageChunk ||
          newMessage instanceof AIMessage
        ) {
          yield {
            event: "persist_ai",
            content: newMessage.text || "no content",
            toolCalls: newMessage.tool_calls
              ? newMessage.tool_calls.map((call) => ({
                  arguments: call.args,
                  id: call.id ?? "",
                  name: call.name,
                }))
              : [],
          };
        } else if (newMessage instanceof ToolMessage) {
          yield {
            event: "persist_tool",
            content: newMessage.text,
            toolCallId: newMessage.tool_call_id,
          };
        }
      }
    }
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      const billed =
        agentTokens ||
        (agentTextChars > 0
          ? estimateFallbackTokens(
              systemPrompt.length + lastUserMessage.length + agentTextChars,
            )
          : 0);
      if (billed > 0) {
        yield { event: "usage", totalTokens: billed };
      }
      return;
    }
    console.error("Error during AI agent stream:", error);
    throw toFriendlyAiError(error);
  }

  const billed =
    agentTokens ||
    (agentTextChars > 0
      ? estimateFallbackTokens(
          systemPrompt.length + lastUserMessage.length + agentTextChars,
        )
      : 0);
  if (billed > 0) {
    yield { event: "usage", totalTokens: billed };
  }
}
