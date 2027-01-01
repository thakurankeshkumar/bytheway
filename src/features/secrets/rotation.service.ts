import { Types } from "mongoose";

import { connectDB } from "@/lib/db/mongoose";
import { getEnv } from "@/lib/env";
import { Secret } from "@/models/Secret.model";
import { AuditEvent } from "@/models/AuditEvent.model";
import { rotateWrappedDEK } from "@/lib/security/secrets";

export class KeyRotationError extends Error {
    constructor(message: string, public status: number) {
        super(message);
        this.name = "KeyRotationError";
    }
}

export async function rotateSecretMasterKey(actorId: string) {
    await connectDB();

    if (!/^[a-f\d]{24}$/i.test(actorId)) {
        throw new KeyRotationError("Invalid actor ID.", 400);
    }

    const env = getEnv();
    const targetVersion = env.BYTHEWAY_ACTIVE_KEY_VERSION;

    if (targetVersion !== 2 || !env.BYTHEWAY_MASTER_KEY_V2) {
        throw new KeyRotationError(
            "Configure master key version 2 and make it active before rotation.",
            409
        );
    }

    let migrated = 0;
    let failed = 0;

    const cursor = Secret.find({ keyVersion: 1 })
        .select("+wrappedDEK keyVersion projectId environmentId")
        .lean()
        .cursor();

    for await (const secret of cursor) {
        try {
            const projectId = secret.projectId.toString();
            const environmentId = secret.environmentId.toString();
            const secretId = secret._id.toString();
            const context = `${projectId}:${environmentId}:${secretId}`;

            const rotated = rotateWrappedDEK(
                secret.wrappedDEK,
                context,
                1,
                2
            );

            const result = await Secret.updateOne(
                {
                    _id: secret._id,
                    keyVersion: 1,
                    wrappedDEK: secret.wrappedDEK,
                },
                {
                    $set: {
                        wrappedDEK: rotated.wrappedDEK,
                        keyVersion: rotated.keyVersion,
                    },
                }
            );

            if (result.modifiedCount === 1) {
                migrated++;
            }
        } catch {
            failed++;
        }
    }

    await AuditEvent.create({
        actorId: new Types.ObjectId(actorId),
        action: "secret_master_key_rotation",
        category: "administration",
        targetType: "secret_collection",
        targetId: null,
        metadata: {
            targetVersion,
            migrated,
            failed,
        },
    });

    return {
        targetVersion,
        migrated,
        failed,
        complete: failed === 0,
    };
}