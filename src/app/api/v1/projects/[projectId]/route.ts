import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { updateProjectSchema } from "@/features/projects/projects.schema";
import { ProjectServiceError, getProject, updateProject, archiveProject, } from "@/features/projects/projects.service";

export const runtime = "nodejs";

type RouteContext = {
    params: Promise<{ projectId: string }>;
};

function handleError(error: unknown) {
    if (error instanceof ProjectServiceError) {
        return Response.json(
            { success: false, message: error.message },
            { status: error.status }
        );
    }

    console.error("Project API error:", error);

    return Response.json(
        { success: false, message: "An unexpected error occurred." },
        { status: 500 }
    );
}

export async function GET(_request: Request, context: RouteContext) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId } = await context.params;

        const project = await getProject(
            auth.session.user.id,
            projectId
        );

        return Response.json({
            success: true,
            data: project,
        });
    } catch (error) {
        return handleError(error);
    }
}

export async function PATCH(request: Request, context: RouteContext) {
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

        const validation = updateProjectSchema.safeParse(body);

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message,
                },
                { status: 400 }
            );
        }

        const project = await updateProject(
            auth.session.user.id,
            projectId,
            validation.data
        );

        return Response.json({
            success: true,
            message: "Project updated successfully.",
            data: project,
        });
    } catch (error) {
        return handleError(error);
    }
}

export async function DELETE(_request: Request, context: RouteContext) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId } = await context.params;

        const result = await archiveProject(
            auth.session.user.id,
            projectId
        );

        return Response.json({
            success: true,
            message: "Project archived successfully.",
            data: result,
        });
    } catch (error) {
        return handleError(error);
    }
}