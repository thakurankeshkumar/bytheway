
import { Schema, model, models } from "mongoose";

const documentSchema = new Schema(
    {
        projectId: {
            type: Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 200,
        },
        type: {
            type: String,
            enum: ["readme", "setup_guide", "notes", "custom"],
            default: "custom",
        },
        content: {
            type: String,
            default: "",
            maxlength: 1000000,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        updatedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        deletedAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
        strict: "throw",
        optimisticConcurrency: true,
        collection: "documents",
    }
);

documentSchema.index({ projectId: 1, deletedAt: 1, updatedAt: -1 });
documentSchema.index({ projectId: 1, type: 1, deletedAt: 1 });

export const Document = models.Document || model("Document", documentSchema);