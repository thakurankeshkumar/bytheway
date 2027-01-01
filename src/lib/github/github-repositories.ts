
import "server-only";

import { z } from "zod";
import { createInstallationAccessToken } from "@/lib/github/github-installation";

const repositorySchema = z.object({
    id: z.number().int().positive(),
    name: z.string(),
    full_name: z.string(),
    private: z.boolean(),
    html_url: z.string().url(),
    default_branch: z.string(),
    description: z.string().nullable(),
    owner: z.object({
        login: z.string(),
        id: z.number().int().positive(),
        type: z.enum(["User", "Organization"]),
    }),
});

const repositoriesResponseSchema = z.object({
    total_count: z.number().int().nonnegative(),
    repositories: z.array(repositorySchema),
});

export async function listInstallationRepositories(
    installationId: string
) {
    const { accessToken } =
        await createInstallationAccessToken(installationId);

    const repositories = [];
    const perPage = 100;
    const maxPages = 50;

    for (let page = 1; page <= maxPages; page++) {
        const response = await fetch(
            `https://api.github.com/installation/repositories?per_page=${perPage}&page=${page}`,
            {
                headers: {
                    Accept: "application/vnd.github+json",
                    Authorization: `Bearer ${accessToken}`,
                    "X-GitHub-Api-Version": "2026-03-10",
                },
                cache: "no-store",
            }
        );

        if (!response.ok) {
            throw new Error(
                `GitHub repository discovery failed (${response.status})`
            );
        }

        const result = repositoriesResponseSchema.safeParse(
            await response.json()
        );

        if (!result.success) {
            throw new Error(
                "GitHub returned an invalid repository list"
            );
        }

        repositories.push(...result.data.repositories);

        if (repositories.length >= result.data.total_count) {
            break;
        }

        if (result.data.repositories.length === 0) {
            break;
        }

        if (page === maxPages) {
            throw new Error(
                "Repository discovery exceeded the pagination limit"
            );
        }
    }

    return repositories.map((repository) => ({
        repositoryId: String(repository.id),
        name: repository.name,
        fullName: repository.full_name,
        isPrivate: repository.private,
        url: repository.html_url,
        defaultBranch: repository.default_branch,
        description: repository.description,
        owner: {
            login: repository.owner.login,
            id: String(repository.owner.id),
            type: repository.owner.type,
        },
    }));
}
