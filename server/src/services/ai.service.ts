import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { env } from "../config/env.js";
import {
  AIMessage,
  createAgent,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from "langchain";
import z from "zod";
import type { MongoMessage } from "../types/chat.js";
import { getMemoryTool, updateMemoryTool,getWebResultTool } from "./ai/tool.js";
import { toFriendlyAiError } from "../utils/errors/formatError.js";

const fastGeminiModel = new ChatGoogleGenerativeAI({
  model: env.geminiModel,
  apiKey: env.geminiApiKey,
  thinkingConfig: { thinkingLevel: "LOW" },
});

const reasoningGeminiModel = new ChatGoogleGenerativeAI({
  model: env.geminiModel,
  apiKey: env.geminiApiKey,
  thinkingConfig: { thinkingBudget: 1024 },
});

const REASONING_PATTERN =
  /```|\b(debug|stack\s*trace|exception|algorithm|time\s*complexity|space\s*complexity|big\s*o|refactor|architecture|system\s*design|trade-?offs?|prove|proof|theorem|equation|calculate|calculus|probability|step\s*by\s*step|compare\s+and\s+contrast|analyze|optimiz(e|ation))\b/i;

function needsDeepThinking(messages: MongoMessage[]): boolean {
  const lastUserMessage = [...messages]
    .reverse()
    .find((m) => m.author === "user")?.content;
  if (!lastUserMessage) return false;
  return (
    lastUserMessage.length > 350 || REASONING_PATTERN.test(lastUserMessage)
  );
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

export async function getStream({
  messages,
  userId,
}: {
  messages: MongoMessage[];
  userId: string;
}): Promise<ReadableStream> {
  const selectedModel = needsDeepThinking(messages)
    ? reasoningGeminiModel
    : fastGeminiModel;

  const agent = createAgent({
    model: selectedModel,
    tools: [getMemoryTool, updateMemoryTool, getWebResultTool],
    systemPrompt: `
    You are Cove, a helpful AI assistant.

    Memory rules:
    - Only call getMemory if you need personal context about the user that isn't already present in the conversation history.
    - Only call updateMemory when the user shares a new personal fact, preference, or long-term goal worth remembering.

    Web search rules:
    - Use getWebResult ONLY when the user asks for real-time, live, or recent information (such as current news, weather, live scores, prices, recent releases, or post-cutoff events) or explicitly asks you to search the web.
    - Do NOT use getWebResult for general knowledge, casual conversation, coding concepts, brainstorming, or general recommendations (such as games, movies, books, or ideas). Answer those directly without searching.

    Current Date: ${new Date().toISOString().split("T")[0]}
    `,
  });

  try {
    const stream = await agent.stream(
      {
        messages: messages.map((message) => {
          if (message.author === "user") {
            return new HumanMessage(message.content);
          } else if(message.author === "ai"){
            return new AIMessage({
              content:message.content,
              tool_calls:message.toolCalls?.map((toolCall) => ({
                name: toolCall.name || "",
                args: toolCall.arguments || {},
                id: toolCall.id || ""
              }))
            });
          } else {
              return new ToolMessage({
                content: message.content,
                tool_call_id: message.toolCallId || "",
              })
          }
        }),
      },
      {
        streamMode: ["messages","values"],
        configurable:{
          userId:userId
        }
      },
    );
    return stream;
  } catch (error) {
    console.error("Failed to start AI stream:", error);
    throw toFriendlyAiError(error);
  }
}
