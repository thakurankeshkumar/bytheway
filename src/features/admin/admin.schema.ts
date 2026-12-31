import { z } from "zod";

export const adminUserListSchema = z.object({
    q: z.string().trim().max(50).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateUserStatusSchema = z.object({
    status: z.enum(["active", "suspended", "disabled"]),
});

export type AdminUserListInput = z.infer<typeof adminUserListSchema>;