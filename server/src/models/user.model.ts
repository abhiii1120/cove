import { model, Schema, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: false,
      default: null,
    },
    googleId: {
      type: String,
      default: undefined,
    },
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },
    avatar: {
      type: String,
      default: null,
    },
    resetPasswordTokenHash: {
      type: String,
      default: null,
    },
    resetPasswordExpriesAt: {
      type: Date,
      default: null,
    },
    dailyTokensUsed: {
      type: Number,
      default: 0,
    },
    dailyTokenResetDate: {
      type: String,
      default: () => new Date().toISOString().slice(0, 10),
    },
  },
  {
    timestamps: true,
  },
);

userSchema.index(
  { googleId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleId: { $type: "string" } },
  },
);

//now using inferschematype we don't have to create another interface for user schema like this 
// {
//     name:string,
//     email:string,
//     passwordHash?:string,
// }
export type UserDocument = InferSchemaType<typeof userSchema> & {
  _id: string;
};

export const userModel = model("User",userSchema)