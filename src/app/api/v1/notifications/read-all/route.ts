import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { markAllNotificationsRead, } from "@/features/notifications/notifications.service";
import { notificationErrorResponse, } from "@/features/notifications/notifications.http";

export const runtime = "nodejs";

export async function PATCH() {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const result = await markAllNotificationsRead(
            auth.session.user.id
        );

        return Response.json({
            success: true,
            message: "All notifications marked as read.",
            data: result,
        });
    } catch (error) {
        return notificationErrorResponse(error);
    }
}