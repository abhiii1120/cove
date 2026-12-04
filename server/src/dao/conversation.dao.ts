import {
  conversationModel,
  type ConversationDocument,
} from "../models/conversation.model.js";
import { messageModel } from "../models/message.model.js";
import { documentModel } from "../models/document.model.js";
import { documentChunkModel } from "../models/documentChunk.model.js";

class ConversationDao {
  async createConversation(input: {
    title: string;
    userId: string;
  }): Promise<ConversationDocument> {
    const conversation = await conversationModel.create({
      title: input.title,
      user: input.userId,
    });
    return conversation;
  }

  async findConversationByIdAndUser(conversationId: string, user: string) {
        return conversationModel.findOne({ _id: conversationId, user }).lean();
    }

  async findConversationsByUser(user:string){
        return conversationModel.find({user}).sort({updatedAt:-1}).lean();
  }

  async updateTitle(conversationId: string, title: string) {
    return conversationModel.findByIdAndUpdate(
      conversationId,
      { $set: { title } },
      { returnDocument: "after" },
    );
  }

  async renameConversation(
    conversationId: string,
    userId: string,
    title: string,
  ) {
    return conversationModel
      .findOneAndUpdate(
        { _id: conversationId, user: userId },
        { $set: { title } },
        { returnDocument: "after" },
      )
      .lean();
  }

  async deleteConversation(conversationId: string, userId: string) {
    const deleted = await conversationModel
      .findOneAndDelete({ _id: conversationId, user: userId })
      .lean();
    if (!deleted) return null;

    await Promise.all([
      messageModel.deleteMany({ conversation: conversationId }),
      documentModel.deleteMany({ conversation: conversationId, user: userId }),
      documentChunkModel.deleteMany({
        conversation: conversationId,
        user: userId,
      }),
    ]);

    return deleted;
  }
}

export const conversationDao = new ConversationDao();
