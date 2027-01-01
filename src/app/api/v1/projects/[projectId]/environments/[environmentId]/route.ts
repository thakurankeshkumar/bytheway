import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { updateEnvironmentSchema, } from "@/features/environments/environments.schema";
import { updateEnvironment, deleteEnvironment, EnvironmentError, } from "@/features/environments/environments.service";

export const runtime = "nodejs";

type Context = {
    params: Promise<{
        projectId: string;
        environmentId: string;
    }>;
};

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

export async function PATCH(request: Request, context: Context) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, environmentId } = await context.params;

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return Response.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        const validation = updateEnvironmentSchema.safeParse(body);

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message,
                },
                { status: 400 }
            );
        }

        const result = await updateEnvironment(
            auth.session.user.id,
            projectId,
            environmentId,
            validation.data
        );

        return Response.json({ success: true, data: result });
    } catch (error) {
        return errorResponse(error);
    }
}

export async function DELETE(_request: Request, context: Context) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, environmentId } = await context.params;

        const result = await deleteEnvironment(
            auth.session.user.id,
            projectId,
            environmentId
        );

        return Response.json({ success: true, data: result });
    } catch (error) {
        return errorResponse(error);
    }
}