import { createHash, randomBytes, } from "node:crypto";

import { Types } from "mongoose";

import { connectDB } from "@/lib/db/mongoose";
import { User } from "@/models/User.model";
import { Project } from "@/models/Project.model";
import { ProjectMember } from "@/models/ProjectMember.model";
import { Invitation } from "@/models/Invitation.model";
import { AuditEvent } from "@/models/AuditEvent.model";

export class CollaborationError extends Error {
    constructor(message: string, public status: number) {
        super(message);
        this.name = "CollaborationError";
    }
}

function validId(value: string) {
    return /^[a-f\d]{24}$/i.test(value);
}

function hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
}

async function getProjectPermission(projectId: string, userId: string) {
    if (!validId(projectId)) {
        throw new CollaborationError("Invalid project ID.", 400);
    }

    const member = await ProjectMember.findOne({
        projectId: new Types.ObjectId(projectId),
        userId: new Types.ObjectId(userId),
    }).lean();

    if (!member) {
        throw new CollaborationError(
            "You do not have access to this project.",
            404
        );
    }

    return member;
}

async function writeAudit(actorId: string, action: string, projectId: string, targetId: Types.ObjectId) {
    try {
        await AuditEvent.create({
            actorId: new Types.ObjectId(actorId),
            action,
            category: "collaboration",
            targetType: "project_member",
            targetId,
            projectId: new Types.ObjectId(projectId),
        });
    } catch (error) {
        console.error("Collaboration audit failed:", error);
    }
}

export async function createInvitation(actorId: string, projectId: string, inviteeUserId: string, role: "admin" | "developer" | "viewer") {
    await connectDB();

    if (!validId(projectId) || !validId(inviteeUserId)) {
        throw new CollaborationError("Invalid ID.", 400);
    }

    const actor = await getProjectPermission(projectId, actorId);

    if (!["owner", "admin"].includes(actor.role)) {
        throw new CollaborationError(
            "Only project owners and admins can invite members.",
            403
        );
    }

    if (actor.role === "admin" && role === "admin") {
        throw new CollaborationError(
            "Only the project owner can invite administrators.",
            403
        );
    }

    const project = await Project.findOne({
        _id: projectId,
        deletedAt: null,
    }).select("_id ownerId");

    if (!project) {
        throw new CollaborationError("Project not found.", 404);
    }

    if (project.ownerId.toString() === inviteeUserId) {
        throw new CollaborationError(
            "The project owner is already a member.",
            409
        );
    }

    const invitee = await User.findOne({
        _id: inviteeUserId,
        status: "active",
    }).select("_id username displayName");

    if (!invitee) {
        throw new CollaborationError(
            "Active user not found.",
            404
        );
    }

    const existingMember = await ProjectMember.exists({
        projectId,
        userId: inviteeUserId,
    });

    if (existingMember) {
        throw new CollaborationError(
            "This user is already a project member.",
            409
        );
    }

    const pendingInvite = await Invitation.exists({
        projectId,
        inviteeUserId,
        status: "pending",
        expiresAt: { $gt: new Date() },
    });

    if (pendingInvite) {
        throw new CollaborationError(
            "A pending invitation already exists.",
            409
        );
    }

    const token = randomBytes(32).toString("base64url");
    const tokenHash = hashToken(token);

    const invitation = await Invitation.create({
        projectId: project._id,
        invitedBy: new Types.ObjectId(actorId),
        inviteeUserId: invitee._id,
        role,
        tokenHash,
        status: "pending",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    await writeAudit(
        actorId,
        "project.invitation_created",
        projectId,
        invitation._id
    );

    return {
        invitationId: invitation._id.toString(),
        invitee: {
            id: invitee._id.toString(),
            username: invitee.username,
            displayName: invitee.displayName,
        },
        role,
        expiresAt: invitation.expiresAt,
        token,
    };
}

export async function respondToInvitation(userId: string, token: string, decision: "accepted" | "declined") {
    await connectDB();

    const invitation = await Invitation.findOne({
        tokenHash: hashToken(token),
        inviteeUserId: new Types.ObjectId(userId),
        status: "pending",
        expiresAt: { $gt: new Date() },
    });

    if (!invitation) {
        throw new CollaborationError(
            "Invitation is invalid, expired or already processed.",
            404
        );
    }

    if (decision === "accepted") {
        const project = await Project.findOne({
            _id: invitation.projectId,
            deletedAt: null,
        }).select("_id");

        if (!project) {
            throw new CollaborationError(
                "The project is no longer available.",
                410
            );
        }

        // Conditional update prevents accepting the same invitation twice.
        const claimed = await Invitation.findOneAndUpdate(
            {
                _id: invitation._id,
                status: "pending",
                expiresAt: { $gt: new Date() },
            },
            {
                $set: {
                    status: "accepted",
                    acceptedAt: new Date(),
                },
            },
            { new: true }
        );

        if (!claimed) {
            throw new CollaborationError(
                "Invitation has already been processed.",
                409
            );
        }

        try {
            await ProjectMember.updateOne(
                {
                    projectId: invitation.projectId,
                    userId: new Types.ObjectId(userId),
                },
                {
                    $setOnInsert: {
                        role: invitation.role,
                        invitedBy: invitation.invitedBy,
                        joinedAt: new Date(),
                    },
                },
                { upsert: true }
            );
        } catch (error) {
            // Restore pending state if membership creation fails.
            await Invitation.updateOne(
                {
                    _id: invitation._id,
                    status: "accepted",
                },
                {
                    $set: {
                        status: "pending",
                        acceptedAt: null,
                    },
                }
            );

            throw error;
        }
    } else {
        const claimed = await Invitation.findOneAndUpdate(
            {
                _id: invitation._id,
                status: "pending",
                expiresAt: { $gt: new Date() },
            },
            {
                $set: { status: "declined" },
            }
        );

        if (!claimed) {
            throw new CollaborationError(
                "Invitation has already been processed.",
                409
            );
        }
    }

    await writeAudit(
        userId,
        `project.invitation_${decision}`,
        invitation.projectId.toString(),
        invitation._id
    );

    return {
        invitationId: invitation._id.toString(),
        status: decision,
    };
}

export async function revokeInvitation(actorId: string, projectId: string, invitationId: string) {
    await connectDB();

    const member = await getProjectPermission(projectId, actorId);

    if (!["owner", "admin"].includes(member.role)) {
        throw new CollaborationError(
            "You cannot revoke invitations.",
            403
        );
    }

    if (!validId(invitationId)) {
        throw new CollaborationError("Invalid invitation ID.", 400);
    }

    const invitation = await Invitation.findOneAndUpdate(
        {
            _id: invitationId,
            projectId,
            status: "pending",
        },
        {
            $set: { status: "revoked" },
        },
        { new: true }
    );

    if (!invitation) {
        throw new CollaborationError(
            "Pending invitation not found.",
            404
        );
    }

    await writeAudit(
        actorId,
        "project.invitation_revoked",
        projectId,
        invitation._id
    );

    return { invitationId, status: "revoked" };
}

export async function listProjectMembers(userId: string, projectId: string) {
    await connectDB();

    await getProjectPermission(projectId, userId);

    const members = await ProjectMember.find({ projectId })
        .populate({
            path: "userId",
            select: "displayName username avatarUrl status",
            match: { status: "active" },
        })
        .lean();

    return members
        .filter((member) => member.userId)
        .map((member) => {
            const user = member.userId as unknown as {
                _id: Types.ObjectId;
                displayName: string;
                username: string;
                avatarUrl?: string | null;
            };

            return {
                id: user._id.toString(),
                displayName: user.displayName,
                username: user.username,
                avatarUrl: user.avatarUrl ?? null,
                role: member.role,
                joinedAt: member.joinedAt,
            };
        });
}

export async function changeMemberRole(actorId: string, projectId: string, targetUserId: string, role: "admin" | "developer" | "viewer") {
    await connectDB();

    const actor = await getProjectPermission(projectId, actorId);

    if (actor.role !== "owner") {
        throw new CollaborationError(
            "Only the project owner can change member roles.",
            403
        );
    }

    if (!validId(targetUserId)) {
        throw new CollaborationError("Invalid user ID.", 400);
    }

    const target = await ProjectMember.findOne({
        projectId,
        userId: targetUserId,
    });

    if (!target) {
        throw new CollaborationError("Project member not found.", 404);
    }

    if (target.role === "owner") {
        throw new CollaborationError(
            "Ownership cannot be changed through this operation.",
            403
        );
    }

    target.role = role;
    await target.save();

    await writeAudit(
        actorId,
        "project.member_role_changed",
        projectId,
        target._id
    );

    return {
        userId: targetUserId,
        role,
    };
}

export async function removeProjectMember(actorId: string, projectId: string, targetUserId: string) {
    await connectDB();

    const actor = await getProjectPermission(projectId, actorId);

    if (!["owner", "admin"].includes(actor.role)) {
        throw new CollaborationError(
            "You cannot remove project members.",
            403
        );
    }

    if (!validId(targetUserId)) {
        throw new CollaborationError("Invalid user ID.", 400);
    }

    if (actorId === targetUserId) {
        throw new CollaborationError(
            "Use a separate leave-project operation to leave a project.",
            400
        );
    }

    const target = await ProjectMember.findOne({
        projectId,
        userId: targetUserId,
    });

    if (!target) {
        throw new CollaborationError("Member not found.", 404);
    }

    if (target.role === "owner") {
        throw new CollaborationError(
            "The project owner cannot be removed.",
            403
        );
    }

    if (actor.role === "admin" && target.role === "admin") {
        throw new CollaborationError(
            "Admins cannot remove other admins.",
            403
        );
    }

    await target.deleteOne();

    await writeAudit(
        actorId,
        "project.member_removed",
        projectId,
        target._id
    );

    return {
        userId: targetUserId,
        removed: true,
    };
}
