
import { Schema, model, models } from "mongoose";

const notificationRecipientSchema = new Schema(
    {
        notificationId: {
            type: Schema.Types.ObjectId,
            ref: "Notification",
            required: true,
        },

        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        deliveredAt: {
            type: Date,
            default: Date.now,
        },

        readAt: {
            type: Date,
            default: null,
        },

        archivedAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        strict: "throw",
        collection: "notificationRecipients",
    }
);

notificationRecipientSchema.index(
    { notificationId: 1, userId: 1 },
    { unique: true }
);

notificationRecipientSchema.index({
    userId: 1,
    readAt: 1,
    createdAt: -1,
});

notificationRecipientSchema.index({
    userId: 1,
    archivedAt: 1,
    createdAt: -1,
});

export const NotificationRecipient = models.NotificationRecipient || model("NotificationRecipient", notificationRecipientSchema);