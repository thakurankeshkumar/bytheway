import { Schema, model, models } from "mongoose";

const githubConnectionSchema = new Schema({
    userId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    githubUserId: {
        type: String,
        required: true
    },
    githubUsername: {
        type: String,
        required: true,
        trim: true
    },
    accessTokenEncrypted: {
        type: String,
        required: true,
        select: false
    },
    refreshTokenEncrypted: {
        type: String,
        default: null,
        select: false
    },
    scopes: {
        type: [String],
        default: []
    },
    connectedAt: {
        type: Date,
        default: Date.now
    },
    tokenExpiresAt: {
        type: Date,
        default: null
    },
    revokedAt: {
        type: Date,
        default: null
    }
}, { timestamps: true, strict: "throw" })

githubConnectionSchema.index({ userId: 1 }, { unique: true })
githubConnectionSchema.index({ githubUserId: 1 }, { unique: true })

export const GithubConnection = models.GithubConnection || model("GithubConnection", githubConnectionSchema)