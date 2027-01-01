import { z } from "zod";

export const createInvitationSchema = z.object({
    inviteeUserId: z.string().regex(/^[a-f\d]{24}$/i),
    role: z.enum(["admin", "developer", "viewer"]),
});

export const invitationTokenSchema = z.object({
    token: z.string().min(32).max(200),
});

export const changeMemberRoleSchema = z.object({
    role: z.enum(["admin", "developer", "viewer"]),
});

export const respondToInvitationSchema = z.object({
    token: z.string().min(32).max(200),
    decision: z.enum(["accepted", "declined"]),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;