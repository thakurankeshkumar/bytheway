import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { respondToInvitationSchema } from "@/features/projects/collaboration.schema";
import { respondToInvitation } from "@/features/projects/collaboration.service";
import { collaborationErrorResponse } from "@/features/projects/collaboration.http";

export const runtime = "nodejs";

export async function POST(request: Request) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return Response.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        const validation = respondToInvitationSchema.safeParse(body);

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message,
                },
                { status: 400 }
            );
        }

        const result = await respondToInvitation(
            auth.session.user.id,
            validation.data.token,
            validation.data.decision
        );

        return Response.json({
            success: true,
            message: `Invitation ${validation.data.decision}.`,
            data: result,
        });
    } catch (error) {
        return collaborationErrorResponse(error);
    }
}