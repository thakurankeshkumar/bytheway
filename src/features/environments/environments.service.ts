import { Types } from "mongoose";

import { connectDB } from "@/lib/db/mongoose";
import { Environment } from "@/models/Environment.model";
import { Project } from "@/models/Project.model";
import { ProjectMember } from "@/models/ProjectMember.model";

export class EnvironmentError extends Error {
    constructor(message: string, public status: number) {
        super(message);
        this.name = "EnvironmentError";
    }
}

function validId(value: string) {
    return /^[a-f\d]{24}$/i.test(value);
}

async function getAccess(projectId: string, userId: string) {
    if (!validId(projectId)) {
        throw new EnvironmentError("Invalid project ID.", 400);
    }

    const member = await ProjectMember.findOne({
        projectId: new Types.ObjectId(projectId),
        userId: new Types.ObjectId(userId),
    }).lean();

    if (!member) {
        throw new EnvironmentError("Project not found.", 404);
    }

    return member;
}

export async function createEnvironment(userId: string, projectId: string, input: { name: string; description: string }) {
    await connectDB();

    const member = await getAccess(projectId, userId);

    if (!["owner", "admin"].includes(member.role)) {
        throw new EnvironmentError(
            "You cannot create environments in this project.",
            403
        );
    }

    const normalizedName = input.name.trim().toLowerCase();

    const environment = await Environment.create({
        projectId: new Types.ObjectId(projectId),
        name: input.name.trim(),
        normalizedName,
        description: input.description,
        createdBy: new Types.ObjectId(userId),
    });

    return {
        id: environment._id.toString(),
        name: environment.name,
        description: environment.description,
        createdAt: environment.createdAt,
    };
}

export async function listEnvironments(userId: string, projectId: string) {
    await connectDB();
    await getAccess(projectId, userId);

    const environments = await Environment.find({ projectId })
        .sort({ createdAt: 1 })
        .lean();

    return environments.map((environment) => ({
        id: environment._id.toString(),
        name: environment.name,
        description: environment.description,
        createdAt: environment.createdAt,
    }));
}

export async function updateEnvironment(userId: string, projectId: string, environmentId: string, input: { name?: string; description?: string }) {
    await connectDB();

    const member = await getAccess(projectId, userId);

    if (!["owner", "admin"].includes(member.role)) {
        throw new EnvironmentError(
            "You cannot update environments.",
            403
        );
    }

    if (!validId(environmentId)) {
        throw new EnvironmentError("Invalid environment ID.", 400);
    }

    const update: Record<string, string> = {};

    if (input.name !== undefined) {
        update.name = input.name.trim();
        update.normalizedName = input.name.trim().toLowerCase();
    }

    if (input.description !== undefined) {
        update.description = input.description;
    }

    const environment = await Environment.findOneAndUpdate(
        {
            _id: environmentId,
            projectId,
        },
        { $set: update },
        { new: true, runValidators: true }
    ).lean();

    if (!environment) {
        throw new EnvironmentError("Environment not found.", 404);
    }

    return {
        id: environment._id.toString(),
        name: environment.name,
        description: environment.description,
    };
}

export async function deleteEnvironment(userId: string, projectId: string, environmentId: string) {
    await connectDB();

    const member = await getAccess(projectId, userId);

    if (!["owner", "admin"].includes(member.role)) {
        throw new EnvironmentError(
            "You cannot delete environments.",
            403
        );
    }

    if (!validId(environmentId)) {
        throw new EnvironmentError("Invalid environment ID.", 400);
    }

    // Prevent deletion while secrets are still attached.
    const { Secret } = await import("@/models/Secret.model");

    const secretExists = await Secret.exists({
        projectId,
        environmentId,
    });

    if (secretExists) {
        throw new EnvironmentError(
            "Delete or move the environment's secrets before deleting this environment.",
            409
        );
    }

    const deleted = await Environment.findOneAndDelete({
        _id: environmentId,
        projectId,
    });

    if (!deleted) {
        throw new EnvironmentError("Environment not found.", 404);
    }

    return { id: environmentId, deleted: true };
}