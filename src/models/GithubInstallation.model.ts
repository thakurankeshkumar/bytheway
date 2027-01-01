import { Schema, model, models } from "mongoose";

const githubInstallationSchema = new Schema(
    {
        installationId: {
            type: String,
            required: true,
            trim: true,
        },

        accountId: {
            type: String,
            required: true,
            trim: true,
        },

        accountLogin: {
            type: String,
            required: true,
            trim: true,
        },

        accountType: {
            type: String,
            enum: ["User", "Organization"],
            required: true,
        },

        repositorySelection: {
            type: String,
            enum: ["all", "selected"],
            required: true,
        },

        installedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        permissions: {
            type: Schema.Types.Mixed,
            default: {},
        },

        suspendedAt: {
            type: Date,
            default: null,
        },

        revokedAt: {
            type: Date,
            default: null,
        },

        connectedAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
        strict: "throw",
        collection: "githubInstallations",
    }
);

// A GitHub installation must only be registered once.
githubInstallationSchema.index({ installationId: 1 }, { unique: true });

// Find installations belonging to a ByTheWay user.
githubInstallationSchema.index({ installedBy: 1, revokedAt: 1, });

// Find installations belonging to a GitHub account.
githubInstallationSchema.index({ accountId: 1, accountType: 1, });

export const GithubInstallation = models.GithubInstallation || model("GithubInstallation", githubInstallationSchema);