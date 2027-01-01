
import "server-only";

import { z } from "zod";
import { generateGitHubAppJWT } from "@/lib/github/github-app";

const githubTokenResponseSchema = z.object({
    token: z.string().min(1),
    expires_at: z.string().datetime({ offset: true }),
    permissions: z.record(z.string(), z.string()),
    repository_selection: z.enum(["all", "selected"]),
});

const installationIdSchema = z
    .string()
    .regex(/^[1-9]\d*$/, "Invalid GitHub installation ID");

const repositoryIdsSchema = z
    .array(z.number().int().positive())
    .min(1)
    .max(500);

export async function createInstallationAccessToken(
    installationId: string,
    repositoryIds?: number[]
) {
    const validInstallationId = installationIdSchema.parse(installationId);

    if (repositoryIds !== undefined) {
        repositoryIdsSchema.parse(repositoryIds);
    }

    const jwt = generateGitHubAppJWT();

    const response = await fetch(
        `https://api.github.com/app/installations/${validInstallationId}/access_tokens`,
        {
            method: "POST",
            headers: {
                Accept: "application/vnd.github+json",
                Authorization: `Bearer ${jwt}`,
                "X-GitHub-Api-Version": "2026-03-10",
                "Content-Type": "application/json",
            },
            ...(repositoryIds
                ? { body: JSON.stringify({ repository_ids: repositoryIds }) }
                : {}),
            cache: "no-store",
        }
    );

    if (!response.ok) {
        const error = await response.json().catch(() => null);

        throw new Error(
            `GitHub installation token request failed (${response.status}): ${typeof error?.message === "string"
                ? error.message
                : "Unknown GitHub API error"
            }`
        );
    }

    const result = githubTokenResponseSchema.safeParse(
        await response.json()
    );

    if (!result.success) {
        throw new Error(
            "GitHub returned an invalid installation token response"
        );
    }

    return {
        accessToken: result.data.token,
        expiresAt: new Date(result.data.expires_at),
        permissions: result.data.permissions,
        repositorySelection: result.data.repository_selection,
    };
}
