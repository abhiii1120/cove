import { tavily } from "@tavily/core";
import { env } from "../config/env.js";

const tvly = tavily({ apiKey: env.tvlyApiKey });

export async function getResultFromWeb({
  query,
}: {
  query: string;
}): Promise<string> {
  const result = await tvly.search(query, {
    maxResults: 5,
    includeAnswer: true,
    topic: "general",
  });

  const parts: string[] = [];

  if (result.answer) {
    parts.push(`Summary: ${result.answer}`);
  }

  if (Array.isArray(result.results) && result.results.length > 0) {
    const sourcesText = result.results
      .slice(0, 5)
      .map(
        (item, idx) =>
          `[${idx + 1}] ${item.title} (${item.url})\n${item.content}`,
      )
      .join("\n\n");
    parts.push(`Web Sources:\n${sourcesText}`);
  }

  return parts.join("\n\n") || "No answer found for the query.";
}
