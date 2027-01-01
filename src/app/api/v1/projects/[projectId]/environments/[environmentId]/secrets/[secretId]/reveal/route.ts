
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth/authorization";
import {
    SecretError,
    revealSecret,
} from "@/features/secrets/secrets.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
    params: Promise<{
        projectId: string;
        environmentId: string;
        secretId: string;
    }>;
};

export async function POST(
    _request: NextRequest,
    context: RouteContext
) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                {
                    success: false,
                    message: auth.message,
                },
                {
                    status: auth.status,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        const { projectId, environmentId, secretId } =
            await context.params;

        const result = await revealSecret(
            auth.session.user.id,
            projectId,
            environmentId,
            secretId
        );

        return NextResponse.json(
            {
                success: true,
                data: result,
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": "no-store, private",
                    "Pragma": "no-cache",
                    "X-Content-Type-Options": "nosniff",
                },
            }
        );
    } catch (error) {
        if (error instanceof SecretError) {
            return NextResponse.json(
                {
                    success: false,
                    message: error.message,
                },
                {
                    status: error.status,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        // Do not log decrypted values or encryption material.
        console.error("Secret reveal operation failed.");

        return NextResponse.json(
            {
                success: false,
                message: "Unable to reveal this secret.",
            },
            {
                status: 500,
                headers: { "Cache-Control": "no-store" },
            }
        );
    }
}
