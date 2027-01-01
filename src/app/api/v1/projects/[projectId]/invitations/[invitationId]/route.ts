import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { revokeInvitation } from "@/features/projects/collaboration.service";
import { collaborationErrorResponse } from "@/features/projects/collaboration.http";

export const runtime = "nodejs";

export async function DELETE(_request: Request,
    context: { params: Promise<{ projectId: string; invitationId: string; }>; }) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, invitationId } = await context.params;

        const result = await revokeInvitation(
            auth.session.user.id,
            projectId,
            invitationId
        );

        return Response.json({
            success: true,
            message: "Invitation revoked.",
            data: result,
        });
    } catch (error) {
        return collaborationErrorResponse(error);
    }
}