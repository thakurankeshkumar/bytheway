import { Types } from "mongoose";

import { User } from "@/models/User.model";
import { Project } from "@/models/Project.model";
import { Task } from "@/models/Task.model";
import { AuditEvent } from "@/models/AuditEvent.model";
import { connectDB } from "@/lib/db/mongoose";

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listPlatformUsers(
    query: string | undefined,
    page: number,
    limit: number
) {
    await connectDB();
    const normalizedQuery = query?.trim();

    const filter = normalizedQuery
        ? {
            $or: [
                { username: new RegExp(escapeRegex(normalizedQuery), "i") },
                { displayName: new RegExp(escapeRegex(normalizedQuery), "i") },
                { email: new RegExp(escapeRegex(normalizedQuery), "i") },
            ],
        }
        : {};

    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
        User.find(filter)
            .select(
                "_id displayName email username avatarUrl systemRole status createdAt lastLoginAt"
            )
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        User.countDocuments(filter),
    ]);

    return {
        users: users.map((user) => ({
            id: user._id.toString(),
            displayName: user.displayName,
            email: user.email,
            username: user.username,
            avatarUrl: user.avatarUrl,
            systemRole: user.systemRole,
            status: user.status,
            createdAt: user.createdAt,
            lastLoginAt: user.lastLoginAt,
        })),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
}

export async function changeUserStatus(
    actorId: string,
    targetUserId: string,
    newStatus: "active" | "suspended" | "disabled"
) {
    await connectDB();
    if (!/^[a-f\d]{24}$/i.test(targetUserId)) {
        return { success: false as const, reason: "invalid_id" as const };
    }

    if (actorId === targetUserId) {
        return { success: false as const, reason: "self_action" as const };
    }

    const target = await User.findById(targetUserId)
        .select("_id systemRole status")
        .lean();

    if (!target) {
        return { success: false as const, reason: "not_found" as const };
    }

    if (target.systemRole === "superadmin") {
        return {
            success: false as const,
            reason: "protected_account" as const,
        };
    }

    if (target.status === newStatus) {
        return {
            success: true as const,
            changed: false,
            status: target.status,
            auditLogged: true,
        };
    }

    const updatedUser = await User.findOneAndUpdate(
        {
            _id: target._id,
            systemRole: { $ne: "superadmin" },
        },
        {
            $set: { status: newStatus },
        },
        {
            new: true,
            runValidators: true,
        }
    )
        .select("_id displayName username status systemRole")
        .lean();

    if (!updatedUser) {
        return {
            success: false as const,
            reason: "protected_account" as const,
        };
    }

    // Record who changed the account status and what changed.
    let auditLogged = true;

    try {
        await AuditEvent.create({
            actorId: new Types.ObjectId(actorId),
            action: "user.status_changed",
            category: "user_management",
            targetType: "user",
            targetId: target._id,
            metadata: {
                previousStatus: target.status,
                newStatus,
            },
        });
    } catch (error) {
        auditLogged = false;
        console.error("Failed to record user status audit event:", error);
    }

    return {
        success: true as const,
        changed: true,
        user: {
            id: updatedUser._id.toString(),
            displayName: updatedUser.displayName,
            username: updatedUser.username,
            status: updatedUser.status,
            systemRole: updatedUser.systemRole,
        },
        auditLogged,
    };
}

export async function getPlatformStats() {
    await connectDB();
    const [
        totalUsers,
        activeUsers,
        suspendedUsers,
        disabledUsers,
        totalProjects,
        totalTasks,
    ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ status: "active" }),
        User.countDocuments({ status: "suspended" }),
        User.countDocuments({ status: "disabled" }),
        Project.countDocuments({ deletedAt: null }),
        Task.countDocuments(),
    ]);

    return {
        users: {
            total: totalUsers,
            active: activeUsers,
            suspended: suspendedUsers,
            disabled: disabledUsers,
        },
        projects: {
            total: totalProjects,
        },
        tasks: {
            total: totalTasks,
        },
    };
}
