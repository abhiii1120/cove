import { model, Schema, Types, type InferSchemaType } from "mongoose";

const messageSchema = new Schema(
  {
    conversation: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    author: {
      type: String,
      enum: ["user", "ai", "tool"],
      default: "user",
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
    },
    toolCalls: [
      {
        arguments: Object,
        id: String,
        name: String,
      },
    ],
    toolCallId:String,
    sources: [
      {
        documentId: String,
        fileName: String,
        pageNumber: Number,
        chunkIndex: Number,
        score: Number,
        snippet: String,
      },
    ],
    images: [
      {
        dataUrl: String,
        mimeType: String,
        name: String,
      },
    ],
    pdfs: [
      {
        fileName: String,
        title: String,
        content: String,
      },
    ],
  },
  {
    timestamps: true,
  },
);

export type messageDocument = InferSchemaType<typeof messageSchema> & {
  _id: Types.ObjectId;
};

export const messageModel = model("Message", messageSchema);
