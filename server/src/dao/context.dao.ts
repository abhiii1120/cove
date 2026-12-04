import { Types } from "mongoose";
import { contextModel } from "../models/context.model.js";

export type MemoryCategory =
  | "identity"
  | "preference"
  | "goal"
  | "context"
  | "general";

export type MemoryFactItem = {
  id: string;
  content: string;
  category: MemoryCategory;
  createdAt: Date;
};

const MAX_FACTS_PER_USER = 50;

class ContextDao {
  private async getOrMigrateDoc(userId: string) {
    const doc = await contextModel.findOne({ user: userId });
    if (!doc) return null;

    if ((!doc.facts || doc.facts.length === 0) && doc.description?.trim()) {
      const migrated = doc.description
        .split(/[;\n]+|,\s*(?=[A-Z])/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .slice(0, MAX_FACTS_PER_USER);

      if (migrated.length > 0) {
        for (const item of migrated) {
          doc.facts.push({
            content: item.slice(0, 300),
            category: "general",
            createdAt: new Date(),
          });
        }
        doc.description = "";
        await doc.save();
      }
    }

    return doc;
  }

  async listFactsByUser(userId: string): Promise<MemoryFactItem[]> {
    const doc = await this.getOrMigrateDoc(userId);
    if (!doc || !doc.facts?.length) return [];

    return doc.facts.map((fact) => ({
      id: fact._id.toString(),
      content: fact.content,
      category: (fact.category as MemoryCategory) ?? "general",
      createdAt: fact.createdAt ?? new Date(),
    }));
  }

  /**
   * Reads formatted discrete memory facts for prompt injection / AI tool.
   */
  async readContextByUser({ userId }: { userId: string }): Promise<string> {
    const facts = await this.listFactsByUser(userId);
    if (!facts.length) {
      return "No Context found for the user";
    }

    return facts.map((f) => `- [${f.category}] ${f.content}`).join("\n");
  }

  async addFact(params: {
    userId: string;
    content: string;
    category?: MemoryCategory;
  }): Promise<{ fact: MemoryFactItem; added: boolean }> {
    const trimmed = params.content.trim().slice(0, 300);
    const category = params.category ?? "general";

    let doc = await this.getOrMigrateDoc(params.userId);
    if (!doc) {
      doc = await contextModel.create({
        user: params.userId,
        description: "",
        facts: [],
      });
    }

    const normalized = trimmed.toLowerCase();
    const existing = doc.facts.find(
      (f) => f.content.trim().toLowerCase() === normalized,
    );
    if (existing) {
      return {
        added: false,
        fact: {
          id: existing._id.toString(),
          content: existing.content,
          category: (existing.category as MemoryCategory) ?? "general",
          createdAt: existing.createdAt ?? new Date(),
        },
      };
    }

    if (doc.facts.length >= MAX_FACTS_PER_USER) {
      doc.facts.shift();
    }

    doc.facts.push({
      content: trimmed,
      category,
      createdAt: new Date(),
    });
    await doc.save();

    const inserted = doc.facts[doc.facts.length - 1]!;
    return {
      added: true,
      fact: {
        id: inserted._id.toString(),
        content: inserted.content,
        category: (inserted.category as MemoryCategory) ?? "general",
        createdAt: inserted.createdAt ?? new Date(),
      },
    };
  }

  /**
   * Backwards-compatible wrapper that appends a discrete memory fact instead of overwriting.
   */
  async updateContextByUser({
    userId,
    description,
    category = "general",
  }: {
    userId: string;
    description: string;
    category?: MemoryCategory;
  }): Promise<string> {
    const { added } = await this.addFact({
      userId,
      content: description,
      category,
    });
    return added
      ? "Memory fact saved successfully"
      : "Memory fact already saved";
  }

  async deleteFact(params: {
    userId: string;
    factId: string;
  }): Promise<boolean> {
    if (!Types.ObjectId.isValid(params.factId)) return false;

    const updated = await contextModel.findOneAndUpdate(
      { user: params.userId, "facts._id": params.factId },
      { $pull: { facts: { _id: params.factId } } },
      { returnDocument: "after" },
    );

    return Boolean(updated);
  }

  async deleteFactByQuery(params: {
    userId: string;
    query: string;
  }): Promise<number> {
    const doc = await this.getOrMigrateDoc(params.userId);
    if (!doc || !doc.facts.length) return 0;

    const q = params.query.trim().toLowerCase();
    if (!q) return 0;

    const beforeCount = doc.facts.length;
    const remaining = doc.facts.filter(
      (f) => !f.content.toLowerCase().includes(q),
    );
    const removedCount = beforeCount - remaining.length;

    if (removedCount > 0) {
      doc.set("facts", remaining);
      await doc.save();
    }

    return removedCount;
  }

  async clearFacts(userId: string): Promise<void> {
    await contextModel.findOneAndUpdate(
      { user: userId },
      { $set: { facts: [], description: "" } },
    );
  }
}

export const contextDao = new ContextDao();
