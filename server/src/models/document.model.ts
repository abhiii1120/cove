import { model, Schema, Types, type InferSchemaType } from "mongoose";

const documentSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    conversation: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    chunkCount: {
      type: Number,
      required: true,
      default: 0,
    },
    pageCount: {
      type: Number,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

export type DocumentRecord = InferSchemaType<typeof documentSchema> & {
  _id: Types.ObjectId;
};

export const documentModel = model("Document", documentSchema);
