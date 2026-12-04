import { model, Schema, Types, type InferSchemaType } from "mongoose";

const memoryFactSchema = new Schema(
  {
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    category: {
      type: String,
      enum: ["identity", "preference", "goal", "context", "general"],
      default: "general",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true },
);

const contextSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    description: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    facts: {
      type: [memoryFactSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

export type ContextDocument = InferSchemaType<typeof contextSchema> & {
  _id: Types.ObjectId;
};

export const contextModel = model("Context", contextSchema);
