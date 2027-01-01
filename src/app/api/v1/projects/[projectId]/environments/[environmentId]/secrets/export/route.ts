import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth/authorization";
import {
    SecretError,
    exportEnvironmentSecrets,
} from "@/features/secrets/secrets.service";

type RouteContext = {
    params: Promise<{
        projectId: string;
        environmentId: string;
    }>;
};

export async function GET(
    _request: NextRequest,
    context: RouteContext
) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, environmentId } = await context.params;

        const result = await exportEnvironmentSecrets(
            auth.session.user.id,
            projectId,
            environmentId
        );

        return new NextResponse(result.content, {
            status: 200,
            headers: {
                "Content-Type": result.contentType,
                "Content-Disposition": 'attachment; filename=".env"',
                "Cache-Control": "no-store, private",
                "X-Content-Type-Options": "nosniff",
            },
        });
    } catch (error) {
        if (error instanceof SecretError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Secret export failed:", error);

        return NextResponse.json(
            { success: false, message: "Unable to export environment secrets." },
            { status: 500 }
        );
    }
}