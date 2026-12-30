import { Schema, model, models } from "mongoose";

const teamSchema = new Schema(
    {
        projectId: {
            type: Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80,
        },
        normalizedName: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
        },
        description: {
            type: String,
            default: "",
            maxlength: 500,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    { timestamps: true, strict: "throw", }
);

teamSchema.index({ projectId: 1, normalizedName: 1 }, { unique: true });

export const Team = models.Team || model("Team", teamSchema);
