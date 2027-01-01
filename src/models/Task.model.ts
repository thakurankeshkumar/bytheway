
import { Schema, model, models } from "mongoose";

const taskSchema = new Schema(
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
        description: {
            type: String,
            default: "",
            maxlength: 10000,
        },
        status: {
            type: String,
            enum: ["todo", "in_progress", "completed"],
            default: "todo",
        },
        priority: {
            type: String,
            enum: ["low", "medium", "high", "critical"],
            default: "medium",
        },
        assigneeId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        dueDate: {
            type: Date,
            default: null,
        },
        completedAt: {
            type: Date,
            default: null,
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
        collection: "tasks",
    }
);

taskSchema.index({ projectId: 1, deletedAt: 1, status: 1 });
taskSchema.index({ projectId: 1, deletedAt: 1, dueDate: 1 });
taskSchema.index({ projectId: 1, assigneeId: 1, status: 1 });

export const Task = models.Task || model("Task", taskSchema);