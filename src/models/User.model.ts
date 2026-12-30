import { Schema, model, models } from "mongoose";

const userSchema = new Schema({
    username: {
        type: String,
        required: true,
        trim: true,
        minlength: 3,
        maxlength: 30
    },
    usernameNormalized: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        unique: true
    },
    usernameChangeAt: {
        type: Date,
        default: null
    },
    email: {
        type: String,
        required: true,
        trim: true
    },
    emailNormalized: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        unique: true
    },
    displayName: {
        type: String,
        required: true,
        trim: true,
        maxlength: 60
    },
    avtarUrl: {
        type: String,
        default: null
    },
    passwordHash: {
        type: String,
        select: false
    },
    emailVerifiedAt: {
        type: Date,
        default: null
    },
    systemRole: {
        type: String,
        enum: ["user", "admin", "superadmin"],
        default: "user",
        required: true
    },
    status: {
        type: String,
        enum: ["active", "suspended", "disabled"],
        default: "active",
        required: true
    },
    lastLoginAt: {
        type: Date,
        default: null
    }
}, { timestamps: true, strict: "throw" })


userSchema.index({ systemRole: 1 }, {
    unique: true,
    partialFilterExpression: { systemRole: "superadmin" },
});

userSchema.index({ displayName: "text" });
export const User = models.User || model("User", userSchema);