
import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth/authorization";
import {
    createTaskSchema,
    listTasksSchema,
} from "@/features/tasks/tasks.schema";
import {
    createTask,
    listTasks,
    TaskError,
} from "@/features/tasks/tasks.service";

type RouteContext = {
    params: Promise<{ projectId: string }>;
};

export async function GET(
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

        const { projectId } = await context.params;
        const params = request.nextUrl.searchParams;

        const parsed = listTasksSchema.safeParse({
            q: params.get("q") ?? undefined,
            status: params.get("status") ?? undefined,
            priority: params.get("priority") ?? undefined,
            assigneeId: params.get("assigneeId") ?? undefined,
            page: params.get("page") ?? undefined,
            limit: params.get("limit") ?? undefined,
        });

        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid query parameters.",
                    errors: parsed.error.flatten(),
                },
                { status: 400 }
            );
        }

        const result = await listTasks(
            auth.session.user.id,
            projectId,
            parsed.data
        );

        return NextResponse.json({ success: true, data: result });
    } catch (error) {
        if (error instanceof TaskError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("List tasks failed.");

        return NextResponse.json(
            { success: false, message: "Unable to list tasks." },
            { status: 500 }
        );
    }
}

export async function POST(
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

        const { projectId } = await context.params;

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        const parsed = createTaskSchema.safeParse(body);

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

        const task = await createTask(
            auth.session.user.id,
            projectId,
            parsed.data
        );

        return NextResponse.json(
            { success: true, data: task },
            { status: 201 }
        );
    } catch (error) {
        if (error instanceof TaskError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Create task failed.");

        return NextResponse.json(
            { success: false, message: "Unable to create task." },
            { status: 500 }
        );
    }
}
