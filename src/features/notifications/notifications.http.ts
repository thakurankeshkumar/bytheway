import { NotificationError } from "./notifications.service";

export function notificationErrorResponse(error: unknown) {
    if (error instanceof NotificationError) {
        return Response.json(
            { success: false, message: error.message },
            { status: error.statusCode }
        );
    }

    console.error("Notification API error:", error);

    return Response.json(
        { success: false, message: "An unexpected error occurred." },
        { status: 500 }
    );
}