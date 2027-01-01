
import { Types } from "mongoose";

import { connectDB } from "@/lib/db/mongoose";
import { Task } from "@/models/Task.model";
import { ProjectMember } from "@/models/ProjectMember.model";
import { User } from "@/models/User.model";
import { AuditEvent } from "@/models/AuditEvent.model";

export class TaskError extends Error {
    constructor(message: string, public status: number) {
        super(message);
        this.name = "TaskError";
    }
}

function validId(value: string) {
    return /^[a-f\d]{24}$/i.test(value);
}

function escapeRegex(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getProjectAccess(projectId: string, userId: string) {
    if (!validId(projectId) || !validId(userId)) {
        throw new TaskError("Invalid resource ID.", 400);
    }

    const member = await ProjectMember.findOne({
        projectId: new Types.ObjectId(projectId),
        userId: new Types.ObjectId(userId),
    }).select("role");

    if (!member) {
        throw new TaskError("Project not found.", 404);
    }

    return member;
}

function requireEditor(role: string) {
    if (!["owner", "admin", "developer"].includes(role)) {
        throw new TaskError("You cannot modify project tasks.", 403);
    }
}

function requireAdmin(role: string) {
    if (!["owner", "admin"].includes(role)) {
        throw new TaskError("Only project owners and admins can delete tasks.", 403);
    }
}

async function validateAssignee(projectId: string, assigneeId: string | null) {
    if (assigneeId === null) return;

    if (!validId(assigneeId)) {
        throw new TaskError("Invalid assignee ID.", 400);
    }

    const member = await ProjectMember.findOne({
        projectId: new Types.ObjectId(projectId),
        userId: new Types.ObjectId(assigneeId),
    }).select("_id");

    if (!member) {
        throw new TaskError(
            "The assignee must be a member of this project.",
            400
        );
    }

    const user = await User.findOne({
        _id: new Types.ObjectId(assigneeId),
        status: "active",
    }).select("_id");

    if (!user) {
        throw new TaskError("The selected assignee is not active.", 400);
    }
}

async function writeTaskAudit(
    actorId: string,
    projectId: string,
    action: string,
    taskId: string,
    metadata: Record<string, unknown> = {}
) {
    try {
        await AuditEvent.create({
            actorId: new Types.ObjectId(actorId),
            action,
            category: "project",
            targetType: "task",
            targetId: taskId,
            projectId: new Types.ObjectId(projectId),
            metadata,
        });
    } catch {
        console.error("Task audit event failed.");
    }
}

function serializeTask(task: {
    _id: Types.ObjectId;
    title: string;
    description: string;
    status: string;
    priority: string;
    assigneeId: Types.ObjectId | null;
    createdBy: Types.ObjectId;
    dueDate: Date | null;
    completedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    __v: number;
}) {
    return {
        id: task._id.toString(),
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        assigneeId: task.assigneeId?.toString() ?? null,
        createdBy: task.createdBy.toString(),
        dueDate: task.dueDate,
        completedAt: task.completedAt,
        createdAt: task.createdAt,
        updatedAt: task.updatedAt,
        version: task.__v,
    };
}

export async function createTask(
    userId: string,
    projectId: string,
    input: {
        title: string;
        description: string;
        status: "todo" | "in_progress" | "completed";
        priority: "low" | "medium" | "high" | "critical";
        assigneeId: string | null;
        dueDate: string | null;
    }
) {
    await connectDB();

    const member = await getProjectAccess(projectId, userId);
    requireEditor(member.role);

    await validateAssignee(projectId, input.assigneeId);

    const completedAt =
        input.status === "completed" ? new Date() : null;

    const task = await Task.create({
        projectId: new Types.ObjectId(projectId),
        title: input.title,
        description: input.description,
        status: input.status,
        priority: input.priority,
        assigneeId: input.assigneeId
            ? new Types.ObjectId(input.assigneeId)
            : null,
        createdBy: new Types.ObjectId(userId),
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        completedAt,
    });

    await writeTaskAudit(
        userId,
        projectId,
        "task_created",
        task._id.toString(),
        { priority: task.priority, status: task.status }
    );

    return serializeTask(task);
}

export async function listTasks(
    userId: string,
    projectId: string,
    input: {
        q?: string;
        status?: "todo" | "in_progress" | "completed";
        priority?: "low" | "medium" | "high" | "critical";
        assigneeId?: string;
        page: number;
        limit: number;
    }
) {
    await connectDB();
    await getProjectAccess(projectId, userId);

    if (input.assigneeId && !validId(input.assigneeId)) {
        throw new TaskError("Invalid assignee ID.", 400);
    }

    const filter: Record<string, unknown> = {
        projectId: new Types.ObjectId(projectId),
        deletedAt: null,
    };

    if (input.status) filter.status = input.status;
    if (input.priority) filter.priority = input.priority;
    if (input.assigneeId) {
        filter.assigneeId = new Types.ObjectId(input.assigneeId);
    }

    if (input.q) {
        const search = new RegExp(escapeRegex(input.q), "i");
        filter.$or = [
            { title: search },
            { description: search },
        ];
    }

    const skip = (input.page - 1) * input.limit;

    const [tasks, total] = await Promise.all([
        Task.find(filter)
            .sort({ dueDate: 1, createdAt: -1 })
            .skip(skip)
            .limit(input.limit)
            .lean(),
        Task.countDocuments(filter),
    ]);

    return {
        items: tasks.map((task) => ({
            id: task._id.toString(),
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            assigneeId: task.assigneeId?.toString() ?? null,
            createdBy: task.createdBy.toString(),
            dueDate: task.dueDate,
            completedAt: task.completedAt,
            createdAt: task.createdAt,
            updatedAt: task.updatedAt,
            version: task.__v,
        })),
        pagination: {
            page: input.page,
            limit: input.limit,
            total,
            totalPages: Math.ceil(total / input.limit),
        },
    };
}

export async function getTask(
    userId: string,
    projectId: string,
    taskId: string
) {
    await connectDB();
    await getProjectAccess(projectId, userId);

    if (!validId(taskId)) {
        throw new TaskError("Invalid task ID.", 400);
    }

    const task = await Task.findOne({
        _id: new Types.ObjectId(taskId),
        projectId: new Types.ObjectId(projectId),
        deletedAt: null,
    });

    if (!task) {
        throw new TaskError("Task not found.", 404);
    }

    return serializeTask(task);
}

export async function updateTask(
    userId: string,
    projectId: string,
    taskId: string,
    input: {
        title?: string;
        description?: string;
        status?: "todo" | "in_progress" | "completed";
        priority?: "low" | "medium" | "high" | "critical";
        assigneeId?: string | null;
        dueDate?: string | null;
        version: number;
    }
) {
    await connectDB();

    const member = await getProjectAccess(projectId, userId);
    requireEditor(member.role);

    if (!validId(taskId)) {
        throw new TaskError("Invalid task ID.", 400);
    }

    if (input.assigneeId !== undefined) {
        await validateAssignee(projectId, input.assigneeId);
    }

    const task = await Task.findOne({
        _id: new Types.ObjectId(taskId),
        projectId: new Types.ObjectId(projectId),
        deletedAt: null,
    });

    if (!task) {
        throw new TaskError("Task not found.", 404);
    }

    if (task.__v !== input.version) {
        throw new TaskError(
            "This task has changed. Refresh and try again.",
            409
        );
    }

    const previousAssignee = task.assigneeId?.toString() ?? null;

    if (input.title !== undefined) task.title = input.title;
    if (input.description !== undefined) task.description = input.description;
    if (input.priority !== undefined) task.priority = input.priority;
    if (input.assigneeId !== undefined) {
        task.assigneeId = input.assigneeId
            ? new Types.ObjectId(input.assigneeId)
            : null;
    }
    if (input.dueDate !== undefined) {
        task.dueDate = input.dueDate ? new Date(input.dueDate) : null;
    }
    if (input.status !== undefined) {
        task.status = input.status;
        task.completedAt =
            input.status === "completed"
                ? task.completedAt ?? new Date()
                : null;
    }

    try {
        await task.save();
    } catch (error) {
        if (error instanceof Error && error.name === "VersionError") {
            throw new TaskError(
                "Another user updated this task. Refresh and try again.",
                409
            );
        }
        throw error;
    }

    await writeTaskAudit(
        userId,
        projectId,
        "task_updated",
        task._id.toString(),
        {
            status: task.status,
            priority: task.priority,
        }
    );

    if (previousAssignee !== (task.assigneeId?.toString() ?? null)) {
        await writeTaskAudit(
            userId,
            projectId,
            "task_assigned",
            task._id.toString(),
            {
                previousAssignee,
                assigneeId: task.assigneeId?.toString() ?? null,
            }
        );
    }

    return serializeTask(task);
}

export async function deleteTask(
    userId: string,
    projectId: string,
    taskId: string
) {
    await connectDB();

    const member = await getProjectAccess(projectId, userId);
    requireAdmin(member.role);

    if (!validId(taskId)) {
        throw new TaskError("Invalid task ID.", 400);
    }

    const task = await Task.findOneAndUpdate(
        {
            _id: new Types.ObjectId(taskId),
            projectId: new Types.ObjectId(projectId),
            deletedAt: null,
        },
        {
            $set: {
                deletedAt: new Date(),
            },
            $inc: { __v: 1 },
        },
        { new: true }
    ).select("_id");

    if (!task) {
        throw new TaskError("Task not found.", 404);
    }

    await writeTaskAudit(
        userId,
        projectId,
        "task_deleted",
        task._id.toString()
    );

    return {
        id: task._id.toString(),
        deleted: true,
    };
}
