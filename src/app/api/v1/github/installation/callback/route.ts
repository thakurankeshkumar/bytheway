import "server-only";

import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";

import { getEnv } from "@/lib/env";
import { requireSession } from "@/lib/auth/authorization";
import { connectDB } from "@/lib/db/mongoose";
import { generateGitHubAppJWT } from "@/lib/github/github-app";
import { getGitHubUserAccessToken } from "@/lib/github/github-token.service";
import { GithubInstallation } from "@/models/GithubInstallation.model";

export const runtime = "nodejs";

const installationIdSchema = z.string().regex(/^[1-9]\d*$/, "Invalid installation ID");

const userInstallationsSchema = z.object({
    total_count: z.number().int().nonnegative(),
    installations: z.array(z.object({ id: z.number().int().positive(), })),
});

const installationSchema = z.object({
    id: z.number().int().positive(),
    app_id: z.number().int().positive(),
    account: z.object({
        id: z.number().int().positive(),
        login: z.string().min(1),
        type: z.enum(["User", "Organization"]),
    }),
    repository_selection: z.enum(["all", "selected"]),
    permissions: z.record(z.string(), z.string()),
    suspended_at: z.string().datetime({ offset: true }).nullable(),
});

function errorResponse(message: string, status: number) {
    return NextResponse.json({ message }, { status });
}

async function getUserInstallations(accessToken: string) {
    const installations = [];
    const perPage = 100;
    const maxPages = 50;

    for (let page = 1; page <= maxPages; page++) {
        const response = await fetch(
            `https://api.github.com/user/installations?per_page=${perPage}&page=${page}`,
            {
                headers: {
                    Accept: "application/vnd.github+json",
                    Authorization: `Bearer ${accessToken}`,
                    "X-GitHub-Api-Version": "2026-03-10",
                },
                cache: "no-store",
                signal: AbortSignal.timeout(15_000),
            }
        );

        if (!response.ok) {
            throw new Error(`Unable to verify GitHub user installations (${response.status}).`);
        }

        const result = userInstallationsSchema.safeParse(
            await response.json()
        );

        if (!result.success) {
            throw new Error("GitHub returned an invalid installation list.");
        }

        installations.push(...result.data.installations);

        if (installations.length >= result.data.total_count) {
            return installations;
        }

        if (result.data.installations.length === 0) {
            return installations;
        }
    }

    throw new Error("GitHub installation pagination limit exceeded.");
}

export async function GET(request: NextRequest) {
    try {
        const authorization = await requireSession(await headers());

        if (!authorization.authorized) {
            return errorResponse(
                authorization.message,
                authorization.status
            );
        }

        const userId = authorization.session.user.id;

        if (!Types.ObjectId.isValid(userId)) {
            return errorResponse("Invalid ByTheWay user session.", 401);
        }

        const { searchParams } = new URL(request.url);

        const installationIdResult = installationIdSchema.safeParse(searchParams.get("installation_id"));

        const setupAction = searchParams.get("setup_action");

        if (!installationIdResult.success) {
            return errorResponse("Invalid GitHub installation ID.", 400);
        }

        if (setupAction !== "install" && setupAction !== "update") {
            return errorResponse("Unsupported installation action.", 400);
        }

        const installationId = installationIdResult.data;
        const env = getEnv();

        await connectDB();

        // Obtain the GitHub identity previously authorized by this user.
        const userAccessToken = await getGitHubUserAccessToken(userId);

        // First verify that this GitHub user can access the installation.
        const userInstallations = await getUserInstallations(userAccessToken);

        const hasAccess = userInstallations.some(
            (installation) => String(installation.id) === installationId
        );

        if (!hasAccess) {
            return errorResponse(
                "This GitHub account does not have access to the requested installation.",
                403
            );
        }

        // Independently verify the installation belongs to our GitHub App.
        const appJWT = generateGitHubAppJWT();

        const installationResponse = await fetch(
            `https://api.github.com/app/installations/${installationId}`,
            {
                headers: {
                    Accept: "application/vnd.github+json",
                    Authorization: `Bearer ${appJWT}`,
                    "X-GitHub-Api-Version": "2026-03-10",
                },
                cache: "no-store",
                signal: AbortSignal.timeout(15_000),
            }
        );

        if (installationResponse.status === 404) {
            return errorResponse(
                "The installation does not belong to this GitHub App.",
                403
            );
        }

        if (!installationResponse.ok) {
            return errorResponse(
                `GitHub installation verification failed (${installationResponse.status}).`,
                502
            );
        }

        const installationResult = installationSchema.safeParse(
            await installationResponse.json()
        );

        if (!installationResult.success) {
            return errorResponse(
                "GitHub returned invalid installation details.",
                502
            );
        }

        const installation = installationResult.data;

        if (String(installation.id) !== installationId || String(installation.app_id) !== env.GITHUB_APP_ID) {
            return errorResponse(
                "The installation does not belong to this GitHub App.",
                403
            );
        }

        const existingInstallation = await GithubInstallation.findOne({ installationId, }).lean();

        // Never silently transfer an installation between ByTheWay users.
        if (existingInstallation && existingInstallation.installedBy.toString() !== userId) {
            return errorResponse("This GitHub installation is already associated with another ByTheWay account.",
                409
            );
        }

        const update = {
            accountId: String(installation.account.id), accountLogin: installation.account.login,
            accountType: installation.account.type, repositorySelection: installation.repository_selection,
            permissions: installation.permissions, suspendedAt: installation.suspended_at
                ? new Date(installation.suspended_at)
                : null,
            revokedAt: null,
            connectedAt: existingInstallation?.connectedAt ?? new Date(),
        };

        await GithubInstallation.findOneAndUpdate({ installationId },
            {
                $set: update,
                $setOnInsert: {
                    installationId,
                    installedBy: new Types.ObjectId(userId),
                },
            },
            {
                upsert: true,
                new: true,
                runValidators: true,
                setDefaultsOnInsert: true,
            }
        );

        return NextResponse.json({
            success: true,
            message: setupAction === "install" ? "GitHub App installed and connected successfully."
                : "GitHub App installation updated successfully.",
            installation: {
                installationId,
                accountLogin: installation.account.login,
                accountType: installation.account.type,
                repositorySelection: installation.repository_selection,
                suspended: installation.suspended_at !== null,
            },
        });
    } catch (error) {
        console.error("GitHub installation callback failed:", error);

        return errorResponse(
            "Unable to complete GitHub App installation setup.",
            500
        );
    }
}