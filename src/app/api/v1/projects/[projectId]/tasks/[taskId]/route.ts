
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth/authorization";
import { updateTaskSchema } from "@/features/tasks/tasks.schema";
import {
    getTask,
    updateTask,
    deleteTask,
    TaskError,
} from "@/features/tasks/tasks.service";

type RouteContext = {
    params: Promise<{
        projectId: string;
        taskId: string;
    }>;
};

export async function GET(
    _request: NextRequest,
    context: RouteContext
) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, taskId } = await context.params;

        const task = await getTask(
            auth.session.user.id,
            projectId,
            taskId
        );

        return NextResponse.json({ success: true, data: task });
    } catch (error) {
        if (error instanceof TaskError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Get task failed.");

        return NextResponse.json(
            { success: false, message: "Unable to retrieve task." },
            { status: 500 }
        );
    }
}

export async function PATCH(
    request: NextRequest,
    context: RouteContext
) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, taskId } = await context.params;

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        const parsed = updateTaskSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid task data.",
                    errors: parsed.error.flatten(),
                },
                { status: 400 }
            );
        }

        const task = await updateTask(
            auth.session.user.id,
            projectId,
            taskId,
            parsed.data
        );

        return NextResponse.json({ success: true, data: task });
    } catch (error) {
        if (error instanceof TaskError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Update task failed.");

        return NextResponse.json(
            { success: false, message: "Unable to update task." },
            { status: 500 }
        );
    }
}

export async function DELETE(
    _request: NextRequest,
    context: RouteContext
) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, taskId } = await context.params;

        const result = await deleteTask(
            auth.session.user.id,
            projectId,
            taskId
        );

        return NextResponse.json({ success: true, data: result });
    } catch (error) {
        if (error instanceof TaskError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Delete task failed.");

        return NextResponse.json(
            { success: false, message: "Unable to delete task." },
            { status: 500 }
        );
    }
}
