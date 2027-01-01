import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { createInvitationSchema } from "@/features/projects/collaboration.schema";
import { createInvitation } from "@/features/projects/collaboration.service";
import { collaborationErrorResponse } from "@/features/projects/collaboration.http";

export const runtime = "nodejs";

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

        const validation = createInvitationSchema.safeParse(body);

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message,
                },
                { status: 400 }
            );
        }

        const invitation = await createInvitation(
            auth.session.user.id,
            projectId,
            validation.data.inviteeUserId,
            validation.data.role
        );

        return Response.json(
            {
                success: true,
                message: "Invitation created successfully.",
                data: invitation,
            },
            { status: 201 }
        );
    } catch (error) {
        return collaborationErrorResponse(error);
    }
}
