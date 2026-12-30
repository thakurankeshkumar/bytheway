import { Schema, model, models } from "mongoose";

const environmentSchema = new Schema({
    projectId: {
        type: Schema.Types.ObjectId,
        ref: "Project",
        required: true,
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 50,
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
        maxlength: 1000,
    },
    createdBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
}, { timestamps: true, strict: "throw" })

environmentSchema.index({ projectId: 1, normalizedName: 1 }, { unique: true });

export const Environment = models.Environment || model("Environment", environmentSchema);