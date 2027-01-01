import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth/authorization";
import { updateEnvironmentPermissionsSchema } from "@/features/projects/collaboration.schema";
import { EnvironmentError, updateEnvironmentPermissions, } from "@/features/environments/environments.service";

type RouteContext = {
    params: Promise<{
        projectId: string;
        userId: string;
    }>;
};

export async function PATCH(
    request: NextRequest,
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

        const { projectId, userId } = await context.params;

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        const parsed = updateEnvironmentPermissionsSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid request data.",
                    errors: parsed.error.flatten(),
                },
                { status: 400 }
            );
        }

        const result = await updateEnvironmentPermissions(
            auth.session.user.id,
            projectId,
            userId,
            parsed.data.environmentId,
            parsed.data.permissions
        );

        return NextResponse.json({
            success: true,
            data: result,
        });
    } catch (error) {
        if (error instanceof EnvironmentError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Update environment permissions error:", error);

        return NextResponse.json(
            { success: false, message: "Internal server error." },
            { status: 500 }
        );
    }
}