
import { z } from "zod";

const textArray = z.array(z.string().trim().min(1).max(50)).max(20).default([]);

export const createProjectSchema = z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(2000).default(""),
    techStack: textArray,
    tags: textArray,
    status: z.enum([
        "planning",
        "active",
        "paused",
        "completed",
    ]).default("planning"),
});

export const updateProjectSchema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(2000).optional(),
    techStack: textArray.optional(),
    tags: textArray.optional(),
    status: z.enum([
        "planning",
        "active",
        "paused",
        "completed",
    ]).optional(),
}).refine(
    (data) => Object.keys(data).length > 0,
    { message: "Provide at least one field to update." }
);

export const projectListSchema = z.object({
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
});