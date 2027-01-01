import { Types } from "mongoose";

import { connectDB } from "@/lib/db/mongoose";
import { Secret } from "@/models/Secret.model";
import { Environment } from "@/models/Environment.model";
import { ProjectMember } from "@/models/ProjectMember.model";
import { encryptSecret, decryptSecret } from "@/lib/security/secrets";

export class SecretError extends Error {
    constructor(message: string, public status: number) {
        super(message);
        this.name = "SecretError";
    }
}

function validId(value: string) {
    return /^[a-f\d]{24}$/i.test(value);
}

function contextFor(
    projectId: string,
    environmentId: string,
    secretId: string
) {
    return `${projectId}:${environmentId}:${secretId}`;
}

async function getSecretPermission(userId: string, projectId: string, environmentId: string) {
    if (!validId(projectId) || !validId(environmentId)) {
        throw new SecretError("Invalid resource ID.", 400);
    }

    const member = await ProjectMember.findOne({
        projectId: new Types.ObjectId(projectId),
        userId: new Types.ObjectId(userId),
    }).lean();

    if (!member) {
        throw new SecretError("Project not found.", 404);
    }

    const environment = await Environment.findOne({
        _id: environmentId,
        projectId,
    }).select("_id");

    if (!environment) {
        throw new SecretError("Environment not found.", 404);
    }

    if (member.role === "owner") {
        return {
            canView: true,
            canReveal: true,
            canEdit: true,
            canExport: true,
        };
    }

    const permission = member.environmentPermissions?.find(
        (item: {
            environmentId: Types.ObjectId;
            canView: boolean;
            canReveal: boolean;
            canEdit: boolean;
            canExport: boolean;
        }) => item.environmentId.toString() === environmentId
    );

    return {
        canView: permission?.canView ?? false,
        canReveal:
            permission?.canView === true &&
            permission?.canReveal === true,
        canEdit:
            permission?.canView === true &&
            permission?.canEdit === true,
        canExport:
            permission?.canView === true &&
            permission?.canExport === true,
    };
}

export async function listSecrets(
    userId: string,
    projectId: string,
    environmentId: string
) {
    await connectDB();

    const permission = await getSecretPermission(
        userId,
        projectId,
        environmentId
    );

    if (!permission.canView) {
        throw new SecretError("You cannot view these secrets.", 403);
    }

    const secrets = await Secret.find({
        projectId,
        environmentId,
    })
        .select("_id key createdAt updatedAt")
        .sort({ keyNormalized: 1 })
        .lean();

    return secrets.map((secret) => ({
        id: secret._id.toString(),
        key: secret.key,
        createdAt: secret.createdAt,
        updatedAt: secret.updatedAt,
        masked: true,
    }));
}

export async function createSecret(
    userId: string,
    projectId: string,
    environmentId: string,
    key: string,
    value: string
) {
    await connectDB();

    const permission = await getSecretPermission(
        userId,
        projectId,
        environmentId
    );

    if (!permission.canEdit) {
        throw new SecretError("You cannot create secrets here.", 403);
    }

    const secretId = new Types.ObjectId();
    const normalizedKey = key.toUpperCase();

    const encrypted = encryptSecret(
        value,
        contextFor(projectId, environmentId, secretId.toString())
    );

    try {
        const secret = await Secret.create({
            _id: secretId,
            projectId: new Types.ObjectId(projectId),
            environmentId: new Types.ObjectId(environmentId),
            key,
            keyNormalized: normalizedKey,
            ...encrypted,
            createdBy: new Types.ObjectId(userId),
            updatedBy: new Types.ObjectId(userId),
        });

        return {
            id: secret._id.toString(),
            key: secret.key,
            masked: true,
            createdAt: secret.createdAt,
        };
    } catch (error) {
        if (
            error &&
            typeof error === "object" &&
            "code" in error &&
            error.code === 11000
        ) {
            throw new SecretError(
                "A secret with this key already exists in this environment.",
                409
            );
        }

        throw error;
    }
}

export async function revealSecret(
    userId: string,
    projectId: string,
    environmentId: string,
    secretId: string
) {
    await connectDB();

    const permission = await getSecretPermission(
        userId,
        projectId,
        environmentId
    );

    if (!permission.canReveal) {
        throw new SecretError("You cannot reveal this secret.", 403);
    }

    if (!validId(secretId)) {
        throw new SecretError("Invalid secret ID.", 400);
    }

    const secret = await Secret.findOne({
        _id: secretId,
        projectId,
        environmentId,
    }).select(
        "+ciphertext +nonce +authTag +wrappedDEK +keyVersion"
    );

    if (!secret) {
        throw new SecretError("Secret not found.", 404);
    }

    const value = decryptSecret(
        {
            ciphertext: secret.ciphertext,
            nonce: secret.nonce,
            authTag: secret.authTag,
            wrappedDEK: secret.wrappedDEK,
            keyVersion: secret.keyVersion,
        },
        contextFor(projectId, environmentId, secretId)
    );

    return {
        id: secret._id.toString(),
        key: secret.key,
        value,
    };
}

export async function updateSecret(
    userId: string,
    projectId: string,
    environmentId: string,
    secretId: string,
    value: string
) {
    await connectDB();

    const permission = await getSecretPermission(
        userId,
        projectId,
        environmentId
    );

    if (!permission.canEdit) {
        throw new SecretError("You cannot edit this secret.", 403);
    }

    if (!validId(secretId)) {
        throw new SecretError("Invalid secret ID.", 400);
    }

    const encrypted = encryptSecret(
        value,
        contextFor(projectId, environmentId, secretId)
    );

    const secret = await Secret.findOneAndUpdate(
        {
            _id: secretId,
            projectId,
            environmentId,
        },
        {
            $set: {
                ...encrypted,
                updatedBy: new Types.ObjectId(userId),
            },
        },
        { new: true, runValidators: true }
    ).select("_id key updatedAt");

    if (!secret) {
        throw new SecretError("Secret not found.", 404);
    }

    return {
        id: secret._id.toString(),
        key: secret.key,
        updatedAt: secret.updatedAt,
        masked: true,
    };
}

export async function deleteSecret(
    userId: string,
    projectId: string,
    environmentId: string,
    secretId: string
) {
    await connectDB();

    const permission = await getSecretPermission(
        userId,
        projectId,
        environmentId
    );

    if (!permission.canEdit) {
        throw new SecretError("You cannot delete this secret.", 403);
    }

    if (!validId(secretId)) {
        throw new SecretError("Invalid secret ID.", 400);
    }

    const secret = await Secret.findOneAndDelete({
        _id: secretId,
        projectId,
        environmentId,
    }).select("_id key");

    if (!secret) {
        throw new SecretError("Secret not found.", 404);
    }

    return {
        id: secret._id.toString(),
        deleted: true,
    };
}