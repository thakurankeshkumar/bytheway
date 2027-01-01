import { Schema, model, models } from "mongoose";


const projectSchema = new Schema({
    ownerId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
    },
    name: {
        type: String,
        required: true,
        trim: true,
        minlength: 2,
        maxlength: 100,
    },
    description: {
        type: String,
        default: "",
        maxlength: 2000,
    },
    githubRepository: {
        repositoryId: {
            type: String,
            default: null
        },
        fullName: {
            type: String,
            default: null
        },
        url: {
            type: String,
            default: null
        },
        defaultBranch: {
            type: String,
            default: null
        }
    },
    techStack: {
        type: [String],
        default: []
    },
    tags: {
        type: [String],
        default: []
    },
    status: {
        type: String,
        enum: [
            "planning",
            "active",
            "paused",
            "completed",
            "archived"
        ],
        default: "planning"
    },
    visibility: {
        type: String,
        enum: ["private"],
        default: "private"
    },
    deletedAt: {
        type: Date,
        default: null
    },
    version: {
        type: Number,
        default: 0
    },
}, { timestamps: true, strict: "throw", collection: "projects" })

projectSchema.index({ ownerId: 1, deletedAt: 1 })
projectSchema.index({ status: 1, deletedAt: 1 })

export const Project = models.Project || model("Project", projectSchema);