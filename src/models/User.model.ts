import { Schema, model, models } from "mongoose";

const userSchema = new Schema(
    {
        displayName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 60,
        },

        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
        },

        emailVerified: {
            type: Boolean,
            default: false,
        },

        avatarUrl: {
            type: String,
            default: null,
        },

        username: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            minlength: 3,
            maxlength: 30,
        },

        displayUsername: {
            type: String,
            default: null,
        },

        usernameChangedAt: {
            type: Date,
            default: null,
        },

        systemRole: {
            type: String,
            enum: ["user", "admin", "superadmin"],
            default: "user",
            required: true,
        },

        status: {
            type: String,
            enum: ["active", "suspended", "disabled"],
            default: "active",
            required: true,
        },

        lastLoginAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        strict: "throw",
        collection: "users",
    }
);

// Authentication indexes are managed by Better Auth.
// Avoid declaring duplicate indexes here.

export const User = models.User || model("User", userSchema);