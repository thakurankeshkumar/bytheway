import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { notificationIdSchema, updateNotificationReadSchema, } from "@/features/notifications/notifications.schema";
import { updateNotificationReadStatus, } from "@/features/notifications/notifications.service";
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
        const parsedId = notificationIdSchema.safeParse(params);

        if (!parsedId.success) {
            return Response.json(
                { success: false, message: "Invalid notification ID." },
                { status: 400 }
            );
        }

        const body = await request.json();
        const parsedBody = updateNotificationReadSchema.safeParse(body);

        if (!parsedBody.success) {
            return Response.json(
                {
                    success: false,
                    message: "Invalid request body.",
                    errors: parsedBody.error.flatten(),
                },
                { status: 400 }
            );
        }

        const result = await updateNotificationReadStatus(
            auth.session.user.id,
            parsedId.data.notificationId,
            parsedBody.data.read
        );

        return Response.json({
            success: true,
            message: parsedBody.data.read
                ? "Notification marked as read."
                : "Notification marked as unread.",
            data: result,
        });
    } catch (error) {
        return notificationErrorResponse(error);
    }
}