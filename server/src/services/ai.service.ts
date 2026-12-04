import { ChatMistralAI } from "@langchain/mistralai";
import { env } from "../config/env.js";
import { AIMessage, createAgent, HumanMessage, ToolMessage } from "langchain";
import z from "zod";
import type { MongoMessage } from "../types/chat.js";
import { getMemoryTool, updateMemoryTool,getWebResultTool } from "./ai/tool.js";
import { toFriendlyAiError } from "../utils/errors/formatError.js";

const smallModel = new ChatMistralAI({
  model: "ministral-14b-2512",
  apiKey: env.mistralapikey,
});

export async function getConversationTitle({
  message,
}: {
  message: string;
}): Promise<string> {
  const agent = createAgent({
    model: smallModel,
    responseFormat: z.object({
      title: z
        .string()
        .max(30)
        .describe("The title of the conversation,max 30 characters"),
    }),
    systemPrompt: `You are an assistant that generates a consise title for a conversation based on user's first message.`,
  });

  try {
    const response = await agent.invoke({
      messages: [new HumanMessage(message)],
    });

    const title = response.structuredResponse?.title?.trim();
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
  const agent = createAgent({
    model: smallModel,
    tools: [getMemoryTool, updateMemoryTool,getWebResultTool],
    systemPrompt: `
    Read the memory context to make the conversation more personlized.
    Mandatory: Update the memory whenever you notice a fact that will be relevant for weeks/months and then respond to the user.
    
    Use the web search tool to look up infromation on the web when you don't know the answer to a question. Always use the web
    search tool when you are unsure about an answer. If you find relevant information, use it to respond to the user.If you
    don't find relevant information, respond with "I couldn't find any relevant information on that topic."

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
