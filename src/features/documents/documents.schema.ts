import { z } from "zod";

const documentTypes = [
    "readme",
    "setup_guide",
    "notes",
    "custom",
] as const;

export const createDocumentSchema = z.object({
    title: z.string().trim().min(2).max(200),
    type: z.enum(documentTypes).default("custom"),
    content: z.string().max(1_000_000).default(""),
});

export const updateDocumentSchema = z.object({
    title: z.string().trim().min(2).max(200).optional(),
    type: z.enum(documentTypes).optional(),
    content: z.string().max(1_000_000).optional(),
    version: z.number().int().nonnegative(),
}).strict().refine(
    (data) =>
        data.title !== undefined ||
        data.type !== undefined ||
        data.content !== undefined,
    {
        message: "Provide at least one field to update.",
    }
);

export const listDocumentsSchema = z.object({
    q: z.string().trim().max(100).optional(),
    type: z.enum(documentTypes).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
});