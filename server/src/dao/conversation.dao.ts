import {
  conversationModel,
  type ConversationDocument,
} from "../models/conversation.model.js";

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
      { new: true },
    );
  }
}

export const conversationDao = new ConversationDao();
