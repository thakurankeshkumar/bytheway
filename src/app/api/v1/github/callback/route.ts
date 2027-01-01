
import "server-only";

import { timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";

import { getEnv } from "@/lib/env";
import { requireSession } from "@/lib/auth/authorization";
import { connectDB } from "@/lib/db/mongoose";
import { encryptSecret } from "@/lib/security/secrets";
import { GithubConnection } from "@/models/GitHubConnection.model";

export const runtime = "nodejs";

const tokenResponseSchema = z.object({
    access_token: z.string().min(1),
    expires_in: z.number().int().positive(),
    refresh_token: z.string().min(1),
    refresh_token_expires_in: z.number().int().positive(),
    scope: z.string(),
    token_type: z.literal("bearer"),
});

const githubUserSchema = z.object({
    id: z.number().int().positive(),
    login: z.string().min(1),
});

function clearOAuthCookies(response: NextResponse) {
    response.cookies.set("github_oauth_state", "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/api/v1/github/callback",
        maxAge: 0,
    });

    response.cookies.set("github_oauth_verifier", "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/api/v1/github/callback",
        maxAge: 0,
    });

    return response;
}

function callbackError(message: string, status: number) {
    return clearOAuthCookies(
        NextResponse.json({ message }, { status })
    );
}

function statesMatch(expected: string, received: string) {
    const expectedBuffer = Buffer.from(expected);
    const receivedBuffer = Buffer.from(received);

    return (
        expectedBuffer.length === receivedBuffer.length &&
        timingSafeEqual(expectedBuffer, receivedBuffer)
    );
}

export async function GET(request: NextRequest) {
    try {
        const authorization = await requireSession(await headers());

        if (!authorization.authorized) {
            return callbackError(
                authorization.message,
                authorization.status
            );
        }

        const userId = authorization.session.user.id;

        if (!Types.ObjectId.isValid(userId)) {
            return callbackError("Invalid ByTheWay user session.", 401);
        }

        const { searchParams } = new URL(request.url);

        // Handle the user declining authorization.
        if (searchParams.has("error")) {
            return callbackError(
                "GitHub authorization was cancelled or denied.",
                400
            );
        }

        const code = searchParams.get("code");
        const receivedState = searchParams.get("state");

        const expectedState = request.cookies.get(
            "github_oauth_state"
        )?.value;

        const codeVerifier = request.cookies.get(
            "github_oauth_verifier"
        )?.value;

        if (!code || !receivedState || !expectedState || !codeVerifier) {
            return callbackError(
                "GitHub authorization data is incomplete or expired. Please try again.",
                400
            );
        }

        if (!statesMatch(expectedState, receivedState)) {
            return callbackError(
                "GitHub authorization state validation failed.",
                403
            );
        }

        const env = getEnv();

        const callbackUrl = new URL(
            "/api/v1/github/callback",
            env.BETTER_AUTH_URL
        ).toString();

        // Exchange the authorization code for user access tokens.
        const tokenResponse = await fetch(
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
                    code,
                    redirect_uri: callbackUrl,
                    code_verifier: codeVerifier,
                }),
                cache: "no-store",
            }
        );

        if (!tokenResponse.ok) {
            return callbackError(
                "GitHub token exchange failed. Please try again.",
                502
            );
        }

        const tokenResult = tokenResponseSchema.safeParse(
            await tokenResponse.json()
        );

        if (!tokenResult.success) {
            return callbackError(
                "GitHub returned an invalid or incomplete token response.",
                502
            );
        }

        const tokens = tokenResult.data;

        // Verify the GitHub account using the newly issued access token.
        const githubUserResponse = await fetch(
            "https://api.github.com/user",
            {
                headers: {
                    Accept: "application/vnd.github+json",
                    Authorization: `Bearer ${tokens.access_token}`,
                    "X-GitHub-Api-Version": "2026-03-10",
                },
                cache: "no-store",
            }
        );

        if (!githubUserResponse.ok) {
            return callbackError(
                "Unable to verify your GitHub account.",
                502
            );
        }

        const githubUserResult = githubUserSchema.safeParse(
            await githubUserResponse.json()
        );

        if (!githubUserResult.success) {
            return callbackError(
                "GitHub returned an invalid account profile.",
                502
            );
        }

        const githubUser = githubUserResult.data;

        // Bind encryption to this exact ByTheWay/GitHub account pair.
        const tokenContext =
            `github:user:${userId}:account:${githubUser.id}`;

        const encryptedAccessToken = encryptSecret(
            tokens.access_token,
            `${tokenContext}:access-token`
        );

        const encryptedRefreshToken = encryptSecret(
            tokens.refresh_token,
            `${tokenContext}:refresh-token`
        );

        await connectDB();

        try {
            await GithubConnection.findOneAndUpdate(
                { userId: new Types.ObjectId(userId) },
                {
                    $set: {
                        githubUserId: String(githubUser.id),
                        githubUsername: githubUser.login,
                        accessTokenEncrypted: JSON.stringify(
                            encryptedAccessToken
                        ),
                        refreshTokenEncrypted: JSON.stringify(
                            encryptedRefreshToken
                        ),
                        scopes: tokens.scope
                            ? tokens.scope.split(" ").filter(Boolean)
                            : [],
                        connectedAt: new Date(),
                        tokenExpiresAt: new Date(
                            Date.now() + tokens.expires_in * 1000
                        ),
                        refreshTokenExpiresAt: new Date(
                            Date.now() +
                            tokens.refresh_token_expires_in * 1000
                        ),
                        revokedAt: null,
                    },
                },
                {
                    upsert: true,
                    new: true,
                    runValidators: true,
                    setDefaultsOnInsert: true,
                }
            );
        } catch (error: unknown) {
            if (
                typeof error === "object" &&
                error !== null &&
                "code" in error &&
                error.code === 11000
            ) {
                return callbackError(
                    "This GitHub account is already connected to another ByTheWay account.",
                    409
                );
            }

            throw error;
        }

        return clearOAuthCookies(
            NextResponse.json({
                success: true,
                message: "GitHub account connected successfully.",
                github: {
                    id: String(githubUser.id),
                    username: githubUser.login,
                },
            })
        );
    } catch (error) {
        console.error("GitHub OAuth callback failed:", error);

        return callbackError(
            "Something went wrong while connecting your GitHub account.",
            500
        );
    }
}
