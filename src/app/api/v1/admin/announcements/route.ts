import { headers } from "next/headers";

import { requirePlatformRole } from "@/lib/auth/authorization";
import { createAnnouncementSchema, } from "@/features/notifications/notifications.schema";
import { createAnnouncement, } from "@/features/notifications/notifications.service";
import { notificationErrorResponse, } from "@/features/notifications/notifications.http";

export const runtime = "nodejs";

export async function POST(request: Request) {
    try {
        const auth = await requirePlatformRole(
            await headers(),
            ["admin", "superadmin"]
        );

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const body = await request.json();
        const parsed = createAnnouncementSchema.safeParse(body);

        if (!parsed.success) {
            return Response.json(
                {
                    success: false,
                    message: "Invalid announcement data.",
                    errors: parsed.error.flatten(),
                },
                { status: 400 }
            );
        }

        if (parsed.data.scheduledAt && parsed.data.scheduledAt > new Date()) {
            return Response.json(
                {
                    success: false,
                    message: "Scheduled announcements are not supported yet.",
                },
                { status: 400 }
            );
        }

        const result = await createAnnouncement(
            auth.session.user.id,
            parsed.data,
            request.headers.get("idempotency-key") ?? undefined
        );

        return Response.json(
            {
                success: true,
                message: "Announcement created.",
                data: result,
            },
            { status: 201 }
        );
    } catch (error) {
        return notificationErrorResponse(error);
    }
}