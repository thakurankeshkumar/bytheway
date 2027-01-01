import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { listNotificationsSchema, } from "@/features/notifications/notifications.schema";
import { listNotifications, NotificationError, } from "@/features/notifications/notifications.service";
import { notificationErrorResponse, } from "@/features/notifications/notifications.http";

export const runtime = "nodejs";

export async function GET(request: Request) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { searchParams } = new URL(request.url);

        const parsed = listNotificationsSchema.safeParse(
            Object.fromEntries(searchParams.entries())
        );

        if (!parsed.success) {
            return Response.json(
                {
                    success: false,
                    message: "Invalid query parameters.",
                    errors: parsed.error.flatten(),
                },
                { status: 400 }
            );
        }

        const result = await listNotifications(
            auth.session.user.id,
            parsed.data
        );

        return Response.json({
            success: true,
            data: result,
        });
    } catch (error) {
        return notificationErrorResponse(error);
    }
}