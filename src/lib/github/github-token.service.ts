import "server-only";

import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { z } from "zod";

import { getEnv } from "@/lib/env";
import { connectDB } from "@/lib/db/mongoose";
import { decryptSecret, encryptSecret } from "@/lib/security/secrets";
import { GithubConnection } from "@/models/GitHubConnection.model";

const refreshResponseSchema = z.object({
    access_token: z.string().min(1),
    expires_in: z.number().int().positive(),
    refresh_token: z.string().min(1),
    refresh_token_expires_in: z.number().int().positive(),
    scope: z.string().optional().default(""),
    token_type: z.literal("bearer"),
});

const REFRESH_EARLY_MS = 5 * 60 * 1000;
const LOCK_DURATION_MS = 30 * 1000;
const WAIT_INTERVAL_MS = 500;
const MAX_WAIT_MS = 10 * 1000;

type StoredToken = {
    ciphertext: string;
    nonce: string;
    authTag: string;
    wrappedDEK: string;
    keyVersion: number;
};

function parseStoredToken(value: string): StoredToken {
    const parsed: unknown = JSON.parse(value);

    const result = z.object({
        ciphertext: z.string(),
        nonce: z.string(),
        authTag: z.string(),
        wrappedDEK: z.string(),
        keyVersion: z.number().int(),
    }).safeParse(parsed);

    if (!result.success) {
        throw new Error("Stored GitHub token is invalid.");
    }

    return result.data;
}

function getTokenContext(userId: string, githubUserId: string) {
    const base = `github:user:${userId}:account:${githubUserId}`;

    return {
        access: `${base}:access-token`,
        refresh: `${base}:refresh-token`,
    };
}

function decryptStoredToken(encryptedValue: string, context: string): string {
    return decryptSecret(
        parseStoredToken(encryptedValue),
        context
    );
}

function encryptStoredToken(plaintext: string, context: string): string {
    return JSON.stringify(encryptSecret(plaintext, context));
}

async function waitForRefresh(userId: Types.ObjectId): Promise<string | null> {
    const startedAt = Date.now();

    while (Date.now() - startedAt < MAX_WAIT_MS) {
        const connection = await GithubConnection.findOne({
            userId,
            revokedAt: null,
        })
            .select("+accessTokenEncrypted")
            .lean();

        if (!connection) {
            throw new Error("GitHub account is not connected.");
        }

        const expiry = connection.tokenExpiresAt?.getTime() ?? 0;

        if (expiry > Date.now() + REFRESH_EARLY_MS) {
            const context = getTokenContext(
                userId.toString(),
                connection.githubUserId
            );

            return decryptStoredToken(
                connection.accessTokenEncrypted,
                context.access
            );
        }

        await new Promise((resolve) =>
            setTimeout(resolve, WAIT_INTERVAL_MS)
        );
    }

    return null;
}

export async function getGitHubUserAccessToken(userId: string): Promise<string> {
    if (!Types.ObjectId.isValid(userId)) {
        throw new Error("Invalid ByTheWay user ID.");
    }

    await connectDB();

    const objectUserId = new Types.ObjectId(userId);

    const connection = await GithubConnection.findOne({
        userId: objectUserId,
        revokedAt: null,
    })
        .select(
            "+accessTokenEncrypted +refreshTokenEncrypted"
        )
        .lean();

    if (!connection) {
        throw new Error("GitHub account is not connected.");
    }

    const context = getTokenContext(userId, connection.githubUserId);
    const now = Date.now();
    const accessExpiry = connection.tokenExpiresAt?.getTime() ?? 0;

    if (accessExpiry > now + REFRESH_EARLY_MS) {
        return decryptStoredToken(
            connection.accessTokenEncrypted,
            context.access
        );
    }

    if (
        !connection.refreshTokenEncrypted ||
        !connection.refreshTokenExpiresAt ||
        connection.refreshTokenExpiresAt.getTime() <= now
    ) {
        throw new Error(
            "GitHub authorization has expired. Please reconnect your GitHub account."
        );
    }

    // Acquire a database-backed refresh lock.
    const lockId = randomUUID();
    const lockExpiry = new Date(now + LOCK_DURATION_MS);

    const lockedConnection = await GithubConnection.findOneAndUpdate(
        {
            _id: connection._id,
            revokedAt: null,
            refreshTokenEncrypted: connection.refreshTokenEncrypted,
            $or: [
                { refreshLockExpiresAt: null },
                { refreshLockExpiresAt: { $exists: false } },
                { refreshLockExpiresAt: { $lte: new Date(now) } },
            ],
        },
        {
            $set: {
                refreshLockId: lockId,
                refreshLockExpiresAt: lockExpiry,
            },
        },
        {
            new: true,
        }
    )
        .select("+refreshTokenEncrypted")
        .lean();

    if (!lockedConnection) {
        const refreshedToken = await waitForRefresh(objectUserId);

        if (refreshedToken) {
            return refreshedToken;
        }

        throw new Error(
            "GitHub token refresh is already in progress. Please retry shortly."
        );
    }

    try {
        const refreshToken = decryptStoredToken(
            lockedConnection.refreshTokenEncrypted!,
            context.refresh
        );

        const env = getEnv();

        const response = await fetch(
            "https://github.com/login/oauth/access_token",
            {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                body: new URLSearchParams({
                    client_id: env.GITHUB_APP_CLIENT_ID,
                    client_secret: env.GITHUB_APP_CLIENT_SECRET,
                    grant_type: "refresh_token",
                    refresh_token: refreshToken,
                }),
                cache: "no-store",
                signal: AbortSignal.timeout(15_000),
            }
        );

        const responseBody: unknown = await response.json().catch(() => null);

        const result = refreshResponseSchema.safeParse(responseBody);

        if (!response.ok || !result.success) {
            const errorCode =
                typeof responseBody === "object" &&
                    responseBody !== null &&
                    "error" in responseBody &&
                    typeof responseBody.error === "string"
                    ? responseBody.error
                    : null;

            if (
                errorCode === "bad_refresh_token" ||
                errorCode === "incorrect_client_credentials"
            ) {
                await GithubConnection.updateOne(
                    { _id: connection._id, refreshLockId: lockId },
                    {
                        $set: { revokedAt: new Date() },
                        $unset: {
                            refreshLockId: 1,
                            refreshLockExpiresAt: 1,
                        },
                    }
                );

                throw new Error(
                    "GitHub authorization has expired. Please reconnect your GitHub account."
                );
            }

            throw new Error(
                `GitHub token refresh failed (${response.status}).`
            );
        }

        const tokens = result.data;

        const newAccessToken = encryptStoredToken(
            tokens.access_token,
            context.access
        );

        const newRefreshToken = encryptStoredToken(
            tokens.refresh_token,
            context.refresh
        );

        const updated = await GithubConnection.updateOne(
            {
                _id: connection._id,
                refreshLockId: lockId,
                refreshTokenEncrypted: connection.refreshTokenEncrypted,
                revokedAt: null,
            },
            {
                $set: {
                    accessTokenEncrypted: newAccessToken,
                    refreshTokenEncrypted: newRefreshToken,
                    tokenExpiresAt: new Date(
                        Date.now() + tokens.expires_in * 1000
                    ),
                    refreshTokenExpiresAt: new Date(
                        Date.now() +
                        tokens.refresh_token_expires_in * 1000
                    ),
                    scopes: tokens.scope
                        ? tokens.scope.split(" ").filter(Boolean)
                        : connection.scopes,
                },
                $unset: {
                    refreshLockId: 1,
                    refreshLockExpiresAt: 1,
                },
            }
        );

        if (updated.modifiedCount !== 1) {
            throw new Error(
                "GitHub tokens could not be saved. Reconnection may be required."
            );
        }

        return tokens.access_token;
    } catch (error) {
        // Release our lock after a failure, without touching another request's lock.
        await GithubConnection.updateOne(
            {
                _id: connection._id,
                refreshLockId: lockId,
            },
            {
                $unset: {
                    refreshLockId: 1,
                    refreshLockExpiresAt: 1,
                },
            }
        );

        throw error;
    }
}