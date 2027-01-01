import { SecretRevealRateLimit } from "@/models/SecretRevealRateLimit.model";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

export async function checkSecretRevealLimit(userId: string, secretId: string) {
    const now = new Date();
    const cutoff = new Date(now.getTime() - WINDOW_MS);
    const expiresAt = new Date(now.getTime() + WINDOW_MS);

    const key = `${userId}:${secretId}`;

    const result = await SecretRevealRateLimit.findOneAndUpdate(
        { key },
        [
            {
                $set: {
                    count: {
                        $cond: [
                            {
                                $or: [
                                    { $eq: [{ $type: "$windowStartedAt" }, "missing"] },
                                    { $lte: ["$windowStartedAt", cutoff] },
                                ],
                            },
                            1,
                            { $add: ["$count", 1] },
                        ],
                    },
                    windowStartedAt: {
                        $cond: [
                            {
                                $or: [
                                    { $eq: [{ $type: "$windowStartedAt" }, "missing"] },
                                    { $lte: ["$windowStartedAt", cutoff] },
                                ],
                            },
                            now,
                            "$windowStartedAt",
                        ],
                    },
                    expiresAt: {
                        $cond: [
                            {
                                $or: [
                                    { $eq: [{ $type: "$windowStartedAt" }, "missing"] },
                                    { $lte: ["$windowStartedAt", cutoff] },
                                ],
                            },
                            expiresAt,
                            "$expiresAt",
                        ],
                    },
                },
            },
        ],
        {
            upsert: true,
            new: true,
            updatePipeline: true,
        }
    );

    if (!result || result.count > MAX_ATTEMPTS) {
        return {
            allowed: false,
            retryAfterSeconds: Math.ceil(WINDOW_MS / 1000),
        };
    }

    return { allowed: true, retryAfterSeconds: 0 };
}