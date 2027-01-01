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



export const updateEnvironmentPermissionsSchema = z.object({
    environmentId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid environment ID."),
    permissions: z.object({
        canView: z.boolean(),
        canReveal: z.boolean(),
        canEdit: z.boolean(),
        canExport: z.boolean(),
    }).strict().refine(
        (permissions) =>
            permissions.canView ||
            (!permissions.canReveal &&
                !permissions.canEdit &&
                !permissions.canExport),
        {
            message: "Reveal, edit, and export permissions require view access.",
        }
    ),
});
