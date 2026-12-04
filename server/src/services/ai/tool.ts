import { tool } from "langchain";
import * as z from "zod";
import { contextDao, type MemoryCategory } from "../../dao/context.dao.js";
import { getResultFromWeb } from "../web.service.js";

export const getMemoryTool = tool(
  async (_input, config) => {
    const userId = config.configurable.userId;
    return contextDao.readContextByUser({ userId });
  },
  {
    name: "getMemory",
    description: "Retrieves all saved long-term memory facts about the user.",
    schema: z.object({}),
  },
);

export const updateMemoryTool = tool(
  async (
    {
      fact,
      category,
    }: { fact: string; category?: MemoryCategory | undefined },
    config,
  ) => {
    const userId = config.configurable.userId;
    return contextDao.updateContextByUser({
      userId,
      description: fact,
      category: category ?? "general",
    });
  },
  {
    name: "updateMemory",
    description:
      "Saves a single new long-term fact, preference, or goal about the user without overwriting existing memories.",
    schema: z.object({
      fact: z
        .string()
        .describe("A concise standalone fact about the user (max 300 chars)."),
      category: z
        .enum(["identity", "preference", "goal", "context", "general"])
        .optional()
        .describe("Category of the memory fact."),
    }),
  },
);

export const deleteMemoryTool = tool(
  async ({ query }: { query: string }, config) => {
    const userId = config.configurable.userId;
    const removed = await contextDao.deleteFactByQuery({ userId, query });
    return removed > 0
      ? `Removed ${removed} matching memory fact(s).`
      : "No matching memory fact was found.";
  },
  {
    name: "deleteMemory",
    description:
      "Deletes saved long-term memory facts matching a keyword or topic when the user asks to forget something.",
    schema: z.object({
      query: z
        .string()
        .describe("Keyword or phrase identifying the memory fact to remove."),
    }),
  },
);

export const getWebResultTool = tool(
  async ({ query }: { query: string }) => {
    return getResultFromWeb({ query });
  },
  {
    name: "getWebResult",
    description: "Searches the web for a given query and returns the result.",
    schema: z.object({
      query: z.string().describe("The searches query to look up on the web."),
    }),
  },
);
