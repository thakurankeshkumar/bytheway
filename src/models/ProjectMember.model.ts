import { Schema, model, models } from "mongoose";

const enviromentPermissionSchema = new Schema({
    enviromentId: {
        type: Schema.Types.ObjectId,
        ref: "Enviroment",
        required: true,
    },
    canView: {
        type: Boolean,
        default: false
    },
    canReveal: {
        type: Boolean,
        default: false
    },
    canEdit: {
        type: Boolean,
        default: false
    },
    canExport: {
        type: Boolean,
        default: false
    },
}, { _id: false })


const projectMemberSchema = new Schema({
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
        default: "developer"
    },
    enviromentPermission: {
        type: [enviromentPermissionSchema],
        default: []
    },
    invitedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    joinedAt: {
        type: Date,
        default: Date.now
    }
}, { timestamps: true, strict: "throw" })

projectMemberSchema.index({ projectId: 1, userId: 1 }, { unique: true });
projectMemberSchema.index({ userId: 1, projectId: 1 });

export const ProjectMember = models.ProjectMember || model("ProjectMember", projectMemberSchema)
