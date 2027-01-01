import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { createEnvironmentSchema, } from "@/features/environments/environments.schema";
import { createEnvironment, listEnvironments, EnvironmentError, } from "@/features/environments/environments.service";

export const runtime = "nodejs";

function errorResponse(error: unknown) {
    if (error instanceof EnvironmentError) {
        return Response.json(
            { success: false, message: error.message },
            { status: error.status }
        );
    }

    console.error("Environment API error:", error);

    return Response.json(
        { success: false, message: "Environment operation failed." },
        { status: 500 }
    );
}

export async function GET(_request: Request, context: { params: Promise<{ projectId: string }> }) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId } = await context.params;

        const environments = await listEnvironments(
            auth.session.user.id,
            projectId
        );

        return Response.json({
            success: true,
            data: environments,
        });
    } catch (error) {
        return errorResponse(error);
    }
}

export async function POST(request: Request, context: { params: Promise<{ projectId: string }> }) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId } = await context.params;

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return Response.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        const validation = createEnvironmentSchema.safeParse(body);

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message,
                },
                { status: 400 }
            );
        }

        const environment = await createEnvironment(
            auth.session.user.id,
            projectId,
            validation.data
        );

        return Response.json(
            { success: true, data: environment },
            { status: 201 }
        );
    } catch (error) {
        return errorResponse(error);
    }
}