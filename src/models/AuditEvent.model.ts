import { Schema, model, models } from "mongoose";

const auditEventSchema = new Schema({
    actorId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    action: {
        type: String,
        required: true,
        maxlength: 150,
    },
    category: {
        type: String,
        enum: [
            "authentication",
            "user_management",
            "project",
            "collaboration",
            "secret",
            "github",
            "notification",
            "administration",
            "system",
        ],
        required: true,
    },
    targetType: {
        type: String,
        required: true,
        maxlength: 100,
    },
    targetId: {
        type: String,
        default: null,
    },
    projectId: {
        type: Schema.Types.ObjectId,
        ref: "Project",
        default: null,
    },
    metadata: {
        type: Schema.Types.Mixed,
        default: {},
    },
    ipAddress: {
        type: String,
        default: null,
        select: false,
    },
    userAgent: {
        type: String,
        default: null,
        select: false,
    }
}, { timestamps: { createdAt: true, updatedAt: false }, strict: "throw", immutable: true, collection: "auditevents", })

auditEventSchema.index({ actorId: 1, createdAt: -1 })
auditEventSchema.index({ category: 1, createdAt: -1 })
auditEventSchema.index({ projectId: 1, createdAt: -1 })

export const AuditEvent = models.AuditEvent || model("AuditEvent", auditEventSchema)