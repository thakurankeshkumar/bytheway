
import { Schema, model, models } from "mongoose";

const environmentPermissionSchema = new Schema(
    {
        environmentId: {
            type: Schema.Types.ObjectId,
            ref: "Environment",
            required: true,
        },
        canView: {
            type: Boolean,
            default: false,
        },
        canReveal: {
            type: Boolean,
            default: false,
        },
        canEdit: {
            type: Boolean,
            default: false,
        },
        canExport: {
            type: Boolean,
            default: false,
        },
    },
    { _id: false }
);

const projectMemberSchema = new Schema(
    {
        projectId: {
            type: Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        role: {
            type: String,
            enum: ["owner", "admin", "developer", "viewer"],
            required: true,
            default: "developer",
        },
        environmentPermissions: {
            type: [environmentPermissionSchema],
            default: [],
        },
        invitedBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        joinedAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
        strict: "throw",
        collection: "projectmembers",
    }
);

projectMemberSchema.index(
    { projectId: 1, userId: 1 },
    { unique: true }
);

projectMemberSchema.index({ userId: 1, projectId: 1 });

export const ProjectMember = models.ProjectMember || model("ProjectMember", projectMemberSchema);
