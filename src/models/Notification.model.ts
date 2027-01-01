
import { Schema, model, models } from "mongoose";

const notificationSchema = new Schema(
    {
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        source: {
            type: String,
            enum: ["system", "admin", "project"],
            required: true,
        },

        type: {
            type: String,
            enum: [
                "announcement",
                "direct_message",
                "project_invitation",
                "member_joined",
                "member_removed",
                "task_assigned",
                "task_updated",
                "document_updated",
                "security_alert",
                "system_message",
            ],
            required: true,
        },

        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150,
        },

        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 5000,
        },

        audience: {
            type: String,
            enum: [
                "user",
                "users",
                "all_users",
                "project",
                "role",
                "team",
                "teams",
            ],
            required: true,
        },

        audienceReference: {
            type: Schema.Types.ObjectId,
            default: null,
        },

        status: {
            type: String,
            enum: ["draft", "queued", "sending", "sent", "failed"],
            default: "queued",
        },

        idempotencyKey: {
            type: String,
            default: null,
        },

        actionUrl: {
            type: String,
            default: null,
            maxlength: 2048,
        },

        recipientCount: {
            type: Number,
            default: 0,
            min: 0,
        },

        scheduledAt: {
            type: Date,
            default: null,
        },

        expiresAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        strict: "throw",
        collection: "notifications",
    }
);

notificationSchema.index(
    { idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            idempotencyKey: { $type: "string" },
        },
    }
);

notificationSchema.index({ status: 1, scheduledAt: 1 });
notificationSchema.index({ source: 1, createdAt: -1 });

export const Notification = models.Notification || model("Notification", notificationSchema);