import { z } from "zod";

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID.");

const notificationTypeSchema = z.enum([
    "announcement",
    "direct_message",
    "project_invitation",
    "member_joined",
    "member_removed",
    "task_assigned",
    "task_updated",
    "document_updated",
    "security_alert",
    "system_message",
]);

const platformRoleSchema = z.enum([
    "user",
    "admin",
    "superadmin",
]);

const baseNotificationSchema = z.object({
    title: z.string().trim().min(2).max(150),
    message: z.string().trim().min(1).max(5000),
    actionUrl: z.string()
        .trim()
        .max(2048)
        .refine(
            (value) =>
                value.startsWith("/") &&
                !value.startsWith("//") &&
                !value.includes("\\"),
            "Action URL must be a safe relative application path."
        )
        .nullable()
        .optional(),
    expiresAt: z.coerce.date().nullable().optional(),
});

// Personal notification: one specific user.
export const createPersonalNotificationSchema = baseNotificationSchema.extend({
    userId: objectIdSchema,
    type: notificationTypeSchema,
}).strict();

// Project notification: recipients are resolved from project membership.
export const createProjectNotificationSchema = baseNotificationSchema.extend({
    projectId: objectIdSchema,
    type: notificationTypeSchema,
}).strict();

// Admin announcement audience options.
const allUsersAudienceSchema = z.object({
    audience: z.literal("all_users"),
}).strict();

const usersAudienceSchema = z.object({
    audience: z.literal("users"),
    userIds: z.array(objectIdSchema).min(1).max(500),
}).strict();

const roleAudienceSchema = z.object({
    audience: z.literal("role"),
    role: platformRoleSchema,
}).strict();

const projectAudienceSchema = z.object({
    audience: z.literal("project"),
    projectId: objectIdSchema,
}).strict();

const teamAudienceSchema = z.object({
    audience: z.literal("team"),
    teamId: objectIdSchema,
}).strict();

const teamsAudienceSchema = z.object({
    audience: z.literal("teams"),
    teamIds: z.array(objectIdSchema).min(1).max(100),
}).strict();

export const createAnnouncementSchema = baseNotificationSchema.extend({
    type: z.literal("announcement"),
    target: z.discriminatedUnion("audience", [
        allUsersAudienceSchema,
        usersAudienceSchema,
        roleAudienceSchema,
        projectAudienceSchema,
        teamAudienceSchema,
        teamsAudienceSchema,
    ]),
    scheduledAt: z.coerce.date().nullable().optional(),
}).strict();

// Notification listing and filtering.
export const listNotificationsSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: z.enum(["true", "false"]).default("false"),
    includeArchived: z.enum(["true", "false"]).default("false"),
}).strict();

// Mark one notification read/unread.
export const updateNotificationReadSchema = z.object({
    read: z.boolean(),
}).strict();

// Notification ID parameter.
export const notificationIdSchema = z.object({
    notificationId: objectIdSchema,
}).strict();

// Export inferred types for service usage.
export type CreatePersonalNotificationInput = z.infer<typeof createPersonalNotificationSchema>;

export type CreateProjectNotificationInput = z.infer<typeof createProjectNotificationSchema>;

export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;

export type ListNotificationsInput = z.infer<typeof listNotificationsSchema>;