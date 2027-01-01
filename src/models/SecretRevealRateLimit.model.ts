import { Schema, model, models } from "mongoose";

const secretRevealRateLimitSchema = new Schema(
    {
        key: {
            type: String,
            required: true,
        },
        count: {
            type: Number,
            required: true,
            default: 0,
        },
        windowStartedAt: {
            type: Date,
            required: true,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
    },
    {
        timestamps: true,
        strict: "throw",
        collection: "secretreveallimits",
    }
);

secretRevealRateLimitSchema.index({ key: 1 }, { unique: true });
secretRevealRateLimitSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);

export const SecretRevealRateLimit = models.SecretRevealRateLimit || model("SecretRevealRateLimit", secretRevealRateLimitSchema);