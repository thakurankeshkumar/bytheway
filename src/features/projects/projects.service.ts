import { Types } from "mongoose";

import { connectDB } from "@/lib/db/mongoose";
import { Project } from "@/models/Project.model";
import { ProjectMember } from "@/models/ProjectMember.model";

export class ProjectServiceError extends Error {
    constructor(message: string, public status: number) {
        super(message);
        this.name = "ProjectServiceError";
    }
}

function isValidId(id: string): boolean {
    return /^[a-f\d]{24}$/i.test(id);
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function requireMembership(projectId: string, userId: string) {
    if (!isValidId(projectId)) {
        throw new ProjectServiceError("Invalid project ID.", 400);
    }

    const member = await ProjectMember.findOne({
        projectId: new Types.ObjectId(projectId),
        userId: new Types.ObjectId(userId),
    }).lean();

    if (!member) {
        throw new ProjectServiceError(
            "You do not have access to this project.",
            404
        );
    }

    return member;
}

export async function createProject(
    userId: string,
    input: {
        name: string;
        description: string;
        techStack: string[];
        tags: string[];
        status: "planning" | "active" | "paused" | "completed";
    }
) {
    await connectDB();

    const ownerId = new Types.ObjectId(userId);

    const project = await Project.create({
        ownerId,
        ...input,
        visibility: "private",
    });

    try {
        await ProjectMember.create({
            projectId: project._id,
            userId: ownerId,
            role: "owner",
            joinedAt: new Date(),
        });
    } catch (error) {
        // Compensating cleanup because this deployment
        // may not support MongoDB transactions.
        try {
            await Project.deleteOne({ _id: project._id });
        } catch (cleanupError) {
            console.error("Project cleanup failed:", cleanupError);
        }

        throw error;
    }

    return {
        id: project._id.toString(),
        name: project.name,
        description: project.description,
        status: project.status,
        techStack: project.techStack,
        tags: project.tags,
        ownerId: project.ownerId.toString(),
        createdAt: project.createdAt,
    };
}

export async function listProjects(
    userId: string,
    query: string | undefined,
    page: number,
    limit: number
) {
    await connectDB();

    const memberships = await ProjectMember.find({ userId: new Types.ObjectId(userId), }).select("projectId").lean();
    const projectIds = memberships.map((member) => member.projectId);

    const filter: Record<string, unknown> = {
        _id: { $in: projectIds },
        deletedAt: null,
    };

    if (query?.trim()) {
        const expression = new RegExp(
            escapeRegex(query.trim()),
            "i"
        );

        filter.$or = [
            { name: expression },
            { description: expression },
            { tags: expression },
            { techStack: expression },
        ];
    }

    const skip = (page - 1) * limit;

    const [projects, total] = await Promise.all([
        Project.find(filter)
            .sort({ updatedAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),

        Project.countDocuments(filter),
    ]);

    return {
        projects: projects.map((project) => ({
            id: project._id.toString(),
            name: project.name,
            description: project.description,
            status: project.status,
            techStack: project.techStack,
            tags: project.tags,
            ownerId: project.ownerId.toString(),
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
        })),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
}

export async function getProject(userId: string, projectId: string) {
    await connectDB();

    await requireMembership(projectId, userId);

    const project = await Project.findOne({
        _id: projectId,
        deletedAt: null,
    }).lean();

    if (!project) {
        throw new ProjectServiceError("Project not found.", 404);
    }

    return {
        id: project._id.toString(),
        name: project.name,
        description: project.description,
        status: project.status,
        techStack: project.techStack,
        tags: project.tags,
        ownerId: project.ownerId.toString(),
        githubRepository: project.githubRepository,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        version: project.version,
    };
}

export async function updateProject(
    userId: string,
    projectId: string,
    input: {
        name?: string;
        description?: string;
        techStack?: string[];
        tags?: string[];
        status?: "planning" | "active" | "paused" | "completed";
    }
) {
    await connectDB();

    const member = await requireMembership(projectId, userId);

    if (!["owner", "admin"].includes(member.role)) {
        throw new ProjectServiceError(
            "You do not have permission to update this project.",
            403
        );
    }

    const project = await Project.findOneAndUpdate(
        {
            _id: projectId,
            deletedAt: null,
        },
        {
            $set: input,
            $inc: { version: 1 },
        },
        {
            new: true,
            runValidators: true,
        }
    ).lean();

    if (!project) {
        throw new ProjectServiceError("Project not found.", 404);
    }

    return {
        id: project._id.toString(),
        name: project.name,
        description: project.description,
        status: project.status,
        techStack: project.techStack,
        tags: project.tags,
        version: project.version,
        updatedAt: project.updatedAt,
    };
}

export async function archiveProject(userId: string, projectId: string) {
    await connectDB();

    const member = await requireMembership(projectId, userId);

    if (member.role !== "owner") {
        throw new ProjectServiceError(
            "Only the project owner can archive this project.",
            403
        );
    }

    const project = await Project.findOneAndUpdate(
        {
            _id: projectId,
            deletedAt: null,
        },
        {
            $set: {
                status: "archived",
                deletedAt: new Date(),
            },
            $inc: { version: 1 },
        },
        { new: true }
    ).lean();

    if (!project) {
        throw new ProjectServiceError("Project not found.", 404);
    }

    return {
        id: project._id.toString(),
        status: project.status,
        archived: true,
    };
}