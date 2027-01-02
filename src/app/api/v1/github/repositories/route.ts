
import "server-only";

import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireSession } from "@/lib/auth/authorization";
import { connectDB } from "@/lib/db/mongoose";
import { GithubInstallation } from "@/models/GithubInstallation.model";
import { listInstallationRepositories } from "@/lib/github/github-repositories";

export const runtime = "nodejs";

const installationIdSchema = z
    .string()
    .regex(/^[1-9]\d*$/, "Invalid GitHub installation ID");

export async function GET(request: NextRequest) {
    try {
        // 1. Authenticate the ByTheWay user.
        const authorization = await requireSession(await headers());

        if (!authorization.authorized) {
            return NextResponse.json(
                { message: authorization.message },
                { status: authorization.status }
            );
        }

        // 2. Validate the installation ID.
        const rawInstallationId =
            request.nextUrl.searchParams.get("installationId");

        const validation = installationIdSchema.safeParse(
            rawInstallationId
        );

        if (!validation.success) {
            return NextResponse.json(
                { message: "A valid installationId is required." },
                { status: 400 }
            );
        }

        const installationId = validation.data;
        const userId = authorization.session.user.id;

        // 3. Connect to the database.
        await connectDB();

        // 4. Verify installation ownership and active status.
        const installation = await GithubInstallation.findOne({
            installationId,
            installedBy: userId,
            revokedAt: null,
            suspendedAt: null,
        })
            .select("_id installationId accountLogin accountType")
            .lean();

        if (!installation) {
            return NextResponse.json(
                {
                    message:
                        "GitHub installation not found or unavailable.",
                },
                { status: 404 }
            );
        }

        // 5. Retrieve repositories using a server-side installation token.
        const repositories = await listInstallationRepositories(
            installation.installationId
        );

        // 6. Return safe repository metadata.
        return NextResponse.json({
            success: true,
            installation: {
                accountLogin: installation.accountLogin,
                accountType: installation.accountType,
            },
            total: repositories.length,
            repositories,
        });
    } catch (error) {
        console.error("GitHub repository listing failed:", error);

        return NextResponse.json(
            {
                message: "Unable to retrieve GitHub repositories.",
            },
            { status: 502 }
        );
    }
}