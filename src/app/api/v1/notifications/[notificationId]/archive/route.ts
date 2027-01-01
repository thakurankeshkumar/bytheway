import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { notificationIdSchema, } from "@/features/notifications/notifications.schema";
import { archiveNotification, } from "@/features/notifications/notifications.service";
import { notificationErrorResponse, } from "@/features/notifications/notifications.http";

export const runtime = "nodejs";

type Context = {
    params: Promise<{ notificationId: string }>;
};

export async function PATCH(request: Request, context: Context) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const params = await context.params;
        const parsed = notificationIdSchema.safeParse(params);

        if (!parsed.success) {
            return Response.json(
                { success: false, message: "Invalid notification ID." },
                { status: 400 }
            );
        }

        const result = await archiveNotification(
            auth.session.user.id,
            parsed.data.notificationId
        );

        return Response.json({
            success: true,
            message: "Notification archived.",
            data: result,
        });
    } catch (error) {
        return notificationErrorResponse(error);
    }
}