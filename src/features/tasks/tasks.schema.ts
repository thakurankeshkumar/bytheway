
import { z } from "zod";

const taskStatus = z.enum(["todo", "in_progress", "completed"]);
const taskPriority = z.enum(["low", "medium", "high", "critical"]);

export const createTaskSchema = z.object({
    title: z.string().trim().min(2).max(200),
    description: z.string().max(10000).default(""),
    status: taskStatus.default("todo"),
    priority: taskPriority.default("medium"),
    assigneeId: z.string().regex(/^[a-f\d]{24}$/i).nullable().default(null),
    dueDate: z.iso.datetime().nullable().default(null),
});

export const updateTaskSchema = z.object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().max(10000).optional(),
    status: taskStatus.optional(),
    priority: taskPriority.optional(),
    assigneeId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
    dueDate: z.iso.datetime().nullable().optional(),
    version: z.number().int().nonnegative(),
}).strict().refine(
    (data) =>
        data.title !== undefined ||
        data.description !== undefined ||
        data.status !== undefined ||
        data.priority !== undefined ||
        data.assigneeId !== undefined ||
        data.dueDate !== undefined,
    { message: "Provide at least one field to update." }
);

export const listTasksSchema = z.object({
    q: z.string().trim().max(100).optional(),
    status: taskStatus.optional(),
    priority: taskPriority.optional(),
    assigneeId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
});
