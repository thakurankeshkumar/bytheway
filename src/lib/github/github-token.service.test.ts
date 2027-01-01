
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    connectDB: vi.fn(),
    getEnv: vi.fn(),
    encryptSecret: vi.fn(),
    decryptSecret: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    updateOne: vi.fn(),
}));

vi.mock("@/lib/db/mongoose", () => ({
    connectDB: mocks.connectDB,
}));

vi.mock("@/lib/env", () => ({
    getEnv: mocks.getEnv,
}));

vi.mock("@/lib/security/secrets", () => ({
    encryptSecret: mocks.encryptSecret,
    decryptSecret: mocks.decryptSecret,
}));

vi.mock("@/models/GitHubConnection.model", () => ({
    GithubConnection: {
        findOne: mocks.findOne,
        findOneAndUpdate: mocks.findOneAndUpdate,
        updateOne: mocks.updateOne,
    },
}));

import { getGitHubUserAccessToken } from "@/lib/github/github-token.service";

const userId = "507f1f77bcf86cd799439011";

const encryptedToken = JSON.stringify({
    ciphertext: "encrypted",
    nonce: "nonce",
    authTag: "tag",
    wrappedDEK: "wrapped",
    keyVersion: 1,
});

function createConnection(overrides: Record<string, unknown> = {}) {
    return {
        _id: "507f1f77bcf86cd799439012",
        userId,
        githubUserId: "123456",
        githubUsername: "test-user",
        accessTokenEncrypted: encryptedToken,
        refreshTokenEncrypted: encryptedToken,
        tokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
        refreshTokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        scopes: ["metadata"],
        revokedAt: null,
        ...overrides,
    };
}

function mockFindOne(connection: ReturnType<typeof createConnection>) {
    mocks.findOne.mockReturnValue({
        select: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue(connection),
        }),
    });
}

function mockRefreshLock(
    connection: ReturnType<typeof createConnection> | null
) {
    mocks.findOneAndUpdate.mockReturnValue({
        select: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue(connection),
        }),
    });
}

describe("GitHub token service", () => {
    beforeEach(() => {
        vi.clearAllMocks();

        mocks.connectDB.mockResolvedValue(undefined);

        mocks.getEnv.mockReturnValue({
            GITHUB_APP_CLIENT_ID: "test-client-id",
            GITHUB_APP_CLIENT_SECRET: "test-client-secret",
        });

        mocks.decryptSecret.mockReturnValue("decrypted-github-token");

        mocks.encryptSecret.mockReturnValue({
            ciphertext: "new-encrypted",
            nonce: "new-nonce",
            authTag: "new-tag",
            wrappedDEK: "new-wrapped",
            keyVersion: 1,
        });

        mocks.updateOne.mockResolvedValue({
            modifiedCount: 1,
        });
    });

    it("reuses a valid access token without refreshing", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");

        mockFindOne(createConnection());

        const token = await getGitHubUserAccessToken(userId);

        expect(token).toBe("decrypted-github-token");
        expect(mocks.findOneAndUpdate).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();

        fetchSpy.mockRestore();
    });

    it("rejects an expired refresh token", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");

        mockFindOne(
            createConnection({
                tokenExpiresAt: new Date(Date.now() - 60_000),
                refreshTokenExpiresAt: new Date(Date.now() - 60_000),
            })
        );

        await expect(
            getGitHubUserAccessToken(userId)
        ).rejects.toThrow(/authorization has expired/i);

        expect(mocks.findOneAndUpdate).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();

        fetchSpy.mockRestore();
    });

    it("refreshes expired access tokens and saves rotated tokens", async () => {
        mockFindOne(
            createConnection({
                tokenExpiresAt: new Date(Date.now() - 60_000),
            })
        );

        mockRefreshLock(
            createConnection({
                tokenExpiresAt: new Date(Date.now() - 60_000),
            })
        );

        const fetchMock = vi.fn().mockResolvedValue(
            new Response(
                JSON.stringify({
                    access_token: "new-access-token",
                    expires_in: 28800,
                    refresh_token: "new-refresh-token",
                    refresh_token_expires_in: 15897600,
                    scope: "metadata",
                    token_type: "bearer",
                }),
                {
                    status: 200,
                    headers: {
                        "Content-Type": "application/json",
                    },
                }
            )
        );

        vi.stubGlobal("fetch", fetchMock);

        const token = await getGitHubUserAccessToken(userId);

        expect(token).toBe("new-access-token");
        expect(fetchMock).toHaveBeenCalledOnce();

        expect(mocks.encryptSecret).toHaveBeenCalledTimes(2);

        expect(mocks.updateOne).toHaveBeenCalledWith(
            expect.objectContaining({
                refreshLockId: expect.any(String),
            }),
            expect.objectContaining({
                $set: expect.objectContaining({
                    accessTokenEncrypted: expect.any(String),
                    refreshTokenEncrypted: expect.any(String),
                    tokenExpiresAt: expect.any(Date),
                    refreshTokenExpiresAt: expect.any(Date),
                }),
                $unset: expect.objectContaining({
                    refreshLockId: 1,
                    refreshLockExpiresAt: 1,
                }),
            })
        );
    });

    it("does not return a token when the connection is missing", async () => {
        mocks.findOne.mockReturnValue({
            select: vi.fn().mockReturnValue({
                lean: vi.fn().mockResolvedValue(null),
            }),
        });

        await expect(
            getGitHubUserAccessToken(userId)
        ).rejects.toThrow("GitHub account is not connected.");

        expect(mocks.findOneAndUpdate).not.toHaveBeenCalled();
    });
});
