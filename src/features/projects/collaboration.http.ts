import { CollaborationError } from "@/features/projects/collaboration.service";

export function collaborationErrorResponse(error: unknown) {
    if (error instanceof CollaborationError) {
        return Response.json(
            {
                success: false,
                message: error.message,
            },
            { status: error.status }
        );
    }

    console.error("Collaboration API error:", error);

    return Response.json(
        {
            success: false,
            message: "An unexpected collaboration error occurred.",
        },
        { status: 500 }
    );
}
