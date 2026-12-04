import { model, Schema, Types, type InferSchemaType } from "mongoose";

const documentChunkSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    conversation: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    document: {
      type: Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
    },
    pageNumber: {
      type: Number,
      default: null,
    },
    content: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

documentChunkSchema.index({ conversation: 1, user: 1 });

export type DocumentChunkRecord = InferSchemaType<typeof documentChunkSchema> & {
  _id: Types.ObjectId;
};

export const documentChunkModel = model("DocumentChunk", documentChunkSchema);
