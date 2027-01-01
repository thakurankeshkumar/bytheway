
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
            validate: {
                validator: (permissions: Array<{
                    environmentId: Schema.Types.ObjectId;
                    canView: boolean;
                    canReveal: boolean;
                    canEdit: boolean;
                    canExport: boolean;
                }>) => {
                    const ids = permissions.map(
                        (permission) => permission.environmentId.toString()
                    );

                    const uniqueIds = new Set(ids);

                    return (
                        uniqueIds.size === ids.length && permissions.every((permission) =>
                            permission.canView || (!permission.canReveal && !permission.canEdit && !permission.canExport)
                        )
                    );
                },
                message: "Environment permissions must be unique and require view access.",
            },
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
