import { userModel } from "../models/user.model.js";

export const DAILY_TOKEN_LIMIT = 15_000;

export function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(date = new Date()): string {
  const next = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1),
  );
  return next.toISOString();
}

export type DailyTokenUsage = {
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
};

class UserDao {
  async createUser(input: {
    name: string;
    email: string;
    passwordHash?: string | null;
    googleId?: string;
    authProvider?: "local" | "google";
    avatar?: string | null;
  }) {
    const user = await userModel.create(input);
    return user;
  }

  async findByEmail(email: string) {
    return userModel.findOne({ email: email.toLowerCase() });
  }

  async findByGoogleId(googleId: string) {
    return userModel.findOne({ googleId });
  }

  async findById(userId: string) {
    return userModel.findById(userId);
  }

  async linkGoogleAccount(
    userId: string,
    input: { googleId: string; avatar?: string | null },
  ) {
    const update: { googleId: string; avatar?: string } = {
      googleId: input.googleId,
    };
    if (input.avatar) {
      update.avatar = input.avatar;
    }
    return userModel.findByIdAndUpdate(
      userId,
      { $set: update },
      { returnDocument: "after" },
    );
  }

  async getDailyTokenUsage(userId: string): Promise<DailyTokenUsage> {
    const today = getUtcDateKey();
    const user = await userModel
      .findById(userId)
      .select("dailyTokensUsed dailyTokenResetDate")
      .lean();

    const used =
      user && user.dailyTokenResetDate === today
        ? Math.max(0, user.dailyTokensUsed ?? 0)
        : 0;

    return {
      used,
      limit: DAILY_TOKEN_LIMIT,
      remaining: Math.max(0, DAILY_TOKEN_LIMIT - used),
      resetAt: getNextUtcMidnightIso(),
    };
  }

  async consumeDailyTokens(
    userId: string,
    tokens: number,
  ): Promise<DailyTokenUsage> {
    const today = getUtcDateKey();
    const increment = Math.max(0, Math.round(tokens));

    const updated = await userModel
      .findOneAndUpdate(
        { _id: userId },
        [
          {
            $set: {
              dailyTokensUsed: {
                $add: [
                  {
                    $cond: [
                      { $eq: ["$dailyTokenResetDate", today] },
                      { $ifNull: ["$dailyTokensUsed", 0] },
                      0,
                    ],
                  },
                  increment,
                ],
              },
              dailyTokenResetDate: today,
            },
          },
        ],
        { returnDocument: "after", updatePipeline: true },
      )
      .select("dailyTokensUsed dailyTokenResetDate")
      .lean();

    const used = Math.max(0, updated?.dailyTokensUsed ?? increment);
    return {
      used,
      limit: DAILY_TOKEN_LIMIT,
      remaining: Math.max(0, DAILY_TOKEN_LIMIT - used),
      resetAt: getNextUtcMidnightIso(),
    };
  }
}

export const userDao = new UserDao();