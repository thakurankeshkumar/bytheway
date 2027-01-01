import { Types } from "mongoose";

import { Notification } from "@/models/Notification.model";
import { NotificationRecipient } from "@/models/NotificationRecipient.model";
import { ProjectMember } from "@/models/ProjectMember.model";
import { Team } from "@/models/Team.model";
import { TeamMember } from "@/models/TeamMember.model";
import { User } from "@/models/User.model";
import { AuditEvent } from "@/models/AuditEvent.model";

import type {
    CreateAnnouncementInput, CreatePersonalNotificationInput, CreateProjectNotificationInput,
    ListNotificationsInput,
} from "./notifications.schema";

export class NotificationError extends Error {
    constructor(
        message: string,
        public statusCode = 400
    ) {
        super(message);
        this.name = "NotificationError";
    }
}

type CreateNotificationData = {
    actorId: Types.ObjectId | null;
    source: "system" | "admin" | "project";
    type: string;
    title: string;
    message: string;
    audience: | "user" | "users" | "all_users" | "project" | "role" | "team" | "teams";
    audienceReference?: Types.ObjectId | null;
    actionUrl?: string | null;
    expiresAt?: Date | null;
    userIds: Types.ObjectId[];
    idempotencyKey?: string;
    projectId?: Types.ObjectId | null;
};

const validId = (id: string) => Types.ObjectId.isValid(id);

const toObjectId = (id: string) => new Types.ObjectId(id);

const uniqueIds = (ids: Types.ObjectId[]) => {
    const map = new Map<string, Types.ObjectId>();

    for (const id of ids) {
        map.set(id.toString(), id);
    }

    return [...map.values()];
};

async function writeNotificationAudit({
    actorId, action, targetId,
    projectId = null, metadata = {}, }: {
        actorId: Types.ObjectId | null;
        action: string;
        targetId: string | null;
        projectId?: Types.ObjectId | null;
        metadata?: Record<string, unknown>;
    }) {
    try {
        await AuditEvent.create({
            actorId,
            action,
            category: "notification",
            targetType: "notification",
            targetId,
            projectId,
            metadata,
        });
    } catch {
        // Audit failure must not undo the primary operation.
    }
}

async function getActiveUserIds(userIds: Types.ObjectId[]) {
    if (!userIds.length) return [];

    const users = await User.find({
        _id: { $in: uniqueIds(userIds) },
        status: "active",
    }).select("_id").lean();

    return users.map((user) => user._id as Types.ObjectId);
}

async function createNotification({
    actorId, source, type,
    title, message, audience, audienceReference = null,
    actionUrl = null, expiresAt = null, userIds, idempotencyKey,
    projectId = null, }: CreateNotificationData) {
    if (expiresAt && expiresAt <= new Date()) {
        throw new NotificationError(
            "Notification expiration must be in the future."
        );
    }

    const recipientIds = await getActiveUserIds(userIds);

    let notification;

    try {
        notification = await Notification.create({
            createdBy: actorId,
            source,
            type,
            title,
            message,
            audience,
            audienceReference,
            status: "sending",
            idempotencyKey: idempotencyKey ?? null,
            actionUrl,
            recipientCount: 0,
            expiresAt,
        });
    } catch (error: unknown) {
        const mongoError = error as {
            code?: number;
        };

        if (mongoError.code === 11000 && idempotencyKey) {
            const existing = await Notification.findOne({
                idempotencyKey,
            }).lean();

            if (existing) return existing;
        }

        throw error;
    }

    try {
        if (recipientIds.length) {
            await NotificationRecipient.bulkWrite(
                recipientIds.map((userId) => ({
                    updateOne: {
                        filter: {
                            notificationId: notification._id,
                            userId,
                        },
                        update: {
                            $setOnInsert: {
                                notificationId: notification._id,
                                userId,
                                deliveredAt: new Date(),
                            },
                        },
                        upsert: true,
                    },
                })),
                { ordered: false }
            );
        }

        const recipientCount = await NotificationRecipient.countDocuments({ notificationId: notification._id, });

        notification.status = "sent";
        notification.recipientCount = recipientCount;
        await notification.save();

        await writeNotificationAudit({
            actorId,
            action: "notification_created",
            targetId: notification._id.toString(),
            projectId,
            metadata: { source, type, audience, recipientCount, },
        });

        return notification;
    } catch (error) {
        await Notification.updateOne(
            { _id: notification._id },
            { $set: { status: "failed" } }
        );

        throw error;
    }
}

// -----------------------------------------------------
// Personal notifications
// -----------------------------------------------------

export async function createPersonalNotification(actorId: string | null, input: CreatePersonalNotificationInput,
    idempotencyKey?: string) {
    if (!validId(input.userId)) {
        throw new NotificationError("Invalid recipient ID.");
    }

    if (actorId && !validId(actorId)) {
        throw new NotificationError("Invalid actor ID.");
    }

    const recipient = await User.findOne({
        _id: input.userId,
        status: "active",
    }).select("_id");

    if (!recipient) {
        throw new NotificationError("Recipient not found.", 404);
    }

    return createNotification({
        actorId: actorId ? toObjectId(actorId) : null,
        source: actorId ? "admin" : "system",
        type: input.type,
        title: input.title,
        message: input.message,
        audience: "user",
        audienceReference: toObjectId(input.userId),
        actionUrl: input.actionUrl ?? null,
        expiresAt: input.expiresAt ?? null,
        userIds: [toObjectId(input.userId)],
        idempotencyKey,
    });
}

// -----------------------------------------------------
// Project notifications
// -----------------------------------------------------

export async function createProjectNotification(actorId: string, input: CreateProjectNotificationInput, idempotencyKey?: string) {
    if (!validId(actorId) || !validId(input.projectId)) {
        throw new NotificationError("Invalid actor or project ID.");
    }

    const projectId = toObjectId(input.projectId);
    const actorObjectId = toObjectId(actorId);

    const actorMembership = await ProjectMember.findOne({
        projectId,
        userId: actorObjectId,
    }).lean();

    if (!actorMembership) {
        throw new NotificationError(
            "You are not a member of this project.",
            403
        );
    }

    const memberships = await ProjectMember.find({
        projectId,
    }).select("userId").lean();

    const userIds = memberships.map(
        (member) => member.userId as Types.ObjectId
    );

    return createNotification({
        actorId: actorObjectId,
        source: "project",
        type: input.type,
        title: input.title,
        message: input.message,
        audience: "project",
        audienceReference: projectId,
        actionUrl: input.actionUrl ?? null,
        expiresAt: input.expiresAt ?? null,
        userIds,
        idempotencyKey,
        projectId,
    });
}

// -----------------------------------------------------
// Platform announcements
// -----------------------------------------------------

async function requirePlatformAdmin(actorId: string) {
    if (!validId(actorId)) {
        throw new NotificationError("Invalid actor ID.");
    }

    const actor = await User.findOne({
        _id: actorId,
        status: "active",
        systemRole: { $in: ["admin", "superadmin"] },
    }).select("_id systemRole").lean();

    if (!actor) {
        throw new NotificationError(
            "Platform administrator access required.",
            403
        );
    }

    return actor;
}

export async function createAnnouncement(actorId: string, input: CreateAnnouncementInput, idempotencyKey?: string) {
    await requirePlatformAdmin(actorId);

    const actorObjectId = toObjectId(actorId);
    const target = input.target;

    let userIds: Types.ObjectId[] = [];
    let audienceReference: Types.ObjectId | null = null;
    let projectId: Types.ObjectId | null = null;
    let audience: CreateNotificationData["audience"];

    if (input.scheduledAt && input.scheduledAt > new Date()) {
        throw new NotificationError(
            "Scheduled announcements are not supported yet."
        );
    }

    if (target.audience === "all_users") {
        audience = "all_users";

        const users = await User.find({ status: "active", }).select("_id").lean();

        userIds = users.map((user) => user._id as Types.ObjectId);
    } else if (target.audience === "users") {
        audience = "users";
        userIds = target.userIds.map(toObjectId);
    } else if (target.audience === "role") {
        audience = "role";

        const users = await User.find({ status: "active", systemRole: target.role, }).select("_id").lean();

        userIds = users.map((user) => user._id as Types.ObjectId);
    } else if (target.audience === "project") {
        audience = "project";
        projectId = toObjectId(target.projectId);
        audienceReference = projectId;

        const memberships = await ProjectMember.find({ projectId, }).select("userId").lean();

        userIds = memberships.map((member) => member.userId as Types.ObjectId);
    } else if (target.audience === "team") {
        audience = "team";
        audienceReference = toObjectId(target.teamId);

        const team = await Team.findById(target.teamId).select("_id projectId").lean();

        if (!team) {
            throw new NotificationError("Team not found.", 404);
        }

        projectId = team.projectId as Types.ObjectId;

        const members = await TeamMember.find({ teamId: team._id, }).select("userId").lean();

        userIds = members.map(
            (member) => member.userId as Types.ObjectId
        );
    } else {
        audience = "teams";

        const teamIds = target.teamIds.map(toObjectId);

        const teams = await Team.find({ _id: { $in: teamIds }, }).select("_id projectId").lean();

        if (teams.length !== teamIds.length) {
            throw new NotificationError(
                "One or more teams could not be found.",
                404
            );
        }

        const projectIds = uniqueIds(teams.map((team) => team.projectId as Types.ObjectId));

        projectId = projectIds.length === 1 ? projectIds[0] : null;

        const members = await TeamMember.find({ teamId: { $in: teamIds }, }).select("userId").lean();

        userIds = members.map((member) => member.userId as Types.ObjectId);
    }

    return createNotification({
        actorId: actorObjectId,
        source: "admin",
        type: "announcement",
        title: input.title,
        message: input.message,
        audience,
        audienceReference,
        actionUrl: input.actionUrl ?? null,
        expiresAt: input.expiresAt ?? null,
        userIds: uniqueIds(userIds),
        idempotencyKey,
        projectId,
    });
}

// -----------------------------------------------------
// List notifications for the current user
// -----------------------------------------------------


export async function listNotifications(
    userId: string,
    input: ListNotificationsInput
) {
    if (!validId(userId)) {
        throw new NotificationError("Invalid user ID.");
    }

    const now = new Date();

    const recipientFilter: Record<string, unknown> = {
        userId: toObjectId(userId),
    };

    if (input.unreadOnly === "true") {
        recipientFilter.readAt = null;
    }

    if (input.includeArchived !== "true") {
        recipientFilter.archivedAt = null;
    }

    const notificationLookup = {
        $lookup: {
            from: "notifications",
            localField: "notificationId",
            foreignField: "_id",
            as: "notification",
        },
    };

    const notificationVisibility = {
        $match: {
            "notification.0": { $exists: true },
        },
    };

    const notificationPipeline = [
        {
            $match: {
                $or: [
                    { "notification.expiresAt": null },
                    { "notification.expiresAt": { $gt: now } },
                ],
                "notification.status": "sent",
            },
        },
    ];

    const [result, unreadResult] = await Promise.all([
        NotificationRecipient.aggregate([
            { $match: recipientFilter },
            notificationLookup,
            { $unwind: "$notification" },
            ...notificationPipeline,
            {
                $facet: {
                    items: [
                        { $sort: { createdAt: -1 } },
                        { $skip: (input.page - 1) * input.limit },
                        { $limit: input.limit },
                        {
                            $project: {
                                recipientId: "$_id",
                                notification: "$notification",
                                deliveredAt: 1,
                                readAt: 1,
                                archivedAt: 1,
                            },
                        },
                    ],
                    total: [{ $count: "count" }],
                },
            },
        ]),

        NotificationRecipient.aggregate([
            {
                $match: {
                    userId: toObjectId(userId),
                    readAt: null,
                    archivedAt: null,
                },
            },
            notificationLookup,
            { $unwind: "$notification" },
            ...notificationPipeline,
            { $count: "count" },
        ]),
    ]);

    const data = result[0];

    const total = data?.total?.[0]?.count ?? 0;
    const unreadCount = unreadResult[0]?.count ?? 0;

    return {
        items: data?.items ?? [],
        pagination: {
            page: input.page,
            limit: input.limit,
            total,
            totalPages: Math.ceil(total / input.limit),
        },
        unreadCount,
    };
}


// -----------------------------------------------------
// Mark one notification read/unread
// -----------------------------------------------------

export async function updateNotificationReadStatus(userId: string, notificationId: string, read: boolean) {
    if (!validId(userId) || !validId(notificationId)) {
        throw new NotificationError("Invalid user or notification ID.");
    }

    const recipient = await NotificationRecipient.findOneAndUpdate(
        {
            userId: toObjectId(userId),
            notificationId: toObjectId(notificationId),
            archivedAt: null,
        },
        {
            $set: { readAt: read ? new Date() : null, },
        },
        { new: true }
    );

    if (!recipient) {
        throw new NotificationError("Notification not found.", 404);
    }

    await writeNotificationAudit({
        actorId: toObjectId(userId),
        action: read ? "notification_marked_read" : "notification_marked_unread",
        targetId: notificationId,
    });

    return recipient;
}

// -----------------------------------------------------
// Mark all notifications as read
// -----------------------------------------------------

export async function markAllNotificationsRead(userId: string) {
    if (!validId(userId)) {
        throw new NotificationError("Invalid user ID.");
    }

    const result = await NotificationRecipient.updateMany(
        {
            userId: toObjectId(userId),
            readAt: null,
            archivedAt: null,
        },
        {
            $set: {
                readAt: new Date(),
            },
        }
    );

    await writeNotificationAudit({
        actorId: toObjectId(userId),
        action: "notifications_marked_all_read",
        targetId: null,
        metadata: { modifiedCount: result.modifiedCount, },
    });

    return {
        modifiedCount: result.modifiedCount,
    };
}

// -----------------------------------------------------
// Archive one notification
// -----------------------------------------------------

export async function archiveNotification(userId: string, notificationId: string) {
    if (!validId(userId) || !validId(notificationId)) {
        throw new NotificationError("Invalid user or notification ID.");
    }

    const recipient = await NotificationRecipient.findOneAndUpdate(
        {
            userId: toObjectId(userId),
            notificationId: toObjectId(notificationId),
            archivedAt: null,
        },
        {
            $set: {
                archivedAt: new Date(),
            },
        },
        { new: true }
    );

    if (!recipient) {
        throw new NotificationError("Notification not found.", 404);
    }

    await writeNotificationAudit({
        actorId: toObjectId(userId),
        action: "notification_archived",
        targetId: notificationId,
    });

    return recipient;
}