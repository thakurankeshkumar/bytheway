import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { changeMemberRole, removeProjectMember } from "@/features/projects/collaboration.service";
import { changeMemberRoleSchema } from "@/features/projects/collaboration.schema";
import { collaborationErrorResponse } from "@/features/projects/collaboration.http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ projectId: string; userId: string; }>; };

export async function PATCH(request: Request, context: RouteContext) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, userId } = await context.params;

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return Response.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        const validation = changeMemberRoleSchema.safeParse(body);

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message,
                },
                { status: 400 }
            );
        }

        const result = await changeMemberRole(
            auth.session.user.id,
            projectId,
            userId,
            validation.data.role
        );

        return Response.json({
            success: true,
            message: "Member role updated.",
            data: result,
        });
    } catch (error) {
        return collaborationErrorResponse(error);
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

        const { projectId, userId } = await context.params;

        const result = await removeProjectMember(
            auth.session.user.id,
            projectId,
            userId
        );

        return Response.json({
            success: true,
            message: "Project member removed.",
            data: result,
        });
    } catch (error) {
        return collaborationErrorResponse(error);
    }
}