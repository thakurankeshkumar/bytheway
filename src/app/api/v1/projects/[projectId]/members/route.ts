import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { listProjectMembers } from "@/features/projects/collaboration.service";
import { collaborationErrorResponse } from "@/features/projects/collaboration.http";

export const runtime = "nodejs";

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

        const members = await listProjectMembers(
            auth.session.user.id,
            projectId
        );

        return Response.json({
            success: true,
            data: members,
            count: members.length,
        });
    } catch (error) {
        return collaborationErrorResponse(error);
    }
}
