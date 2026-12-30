import { Schema, model, models } from "mongoose";

const invitationSchema = new Schema({
    projectId: {
        type: Schema.Types.ObjectId,
        ref: "Project",
        required: true,
        index: true
    },
    invitedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    inviteeUserId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    inviteeEmailNormalized: {
        type: String,
        default: null,
        lowercase: true,
        trim: true,
    },
    role: {
        type: String,
        enum: ["admin", "developer", "viewer"],
        required: true,
        default: "developer"
    },
    tokenHash: {
        type: String,
        select: false,
        default: null
    },
    status: {
        type: String,
        enum: ["pending", "accepted", "declined", "revoked", "expired"],
        default: "pending",
        required: true,
    },
    expiresAt: {
        type: Date,
        required: true,
    },
    acceptedAt: {
        type: Date,
        default: null,
    },
}, { timestamps: true, strict: "throw" })


invitationSchema.index({ projectId: 1, status: 1, expiresAt: 1 })
invitationSchema.index({ tokenHash: 1 }, {
    unique: true,
    partialFilterExpression: {
        tokenHash: {
            $type: "string"
        }
    }
})

export const Invitation = models.Invitation || model("Invitation", invitationSchema);