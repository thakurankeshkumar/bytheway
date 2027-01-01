import { headers } from "next/headers";

import { requireSession } from "@/lib/auth/authorization";
import { createProjectSchema, projectListSchema, } from "@/features/projects/projects.schema";
import { createProject, listProjects, } from "@/features/projects/projects.service";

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

        const url = new URL(request.url);

        const validation = projectListSchema.safeParse({
            q: url.searchParams.get("q") ?? undefined,
            page: url.searchParams.get("page") ?? 1,
            limit: url.searchParams.get("limit") ?? 20,
        });

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message,
                },
                { status: 400 }
            );
        }

        const result = await listProjects(
            auth.session.user.id,
            validation.data.q,
            validation.data.page,
            validation.data.limit
        );

        return Response.json({
            success: true,
            data: result,
        });
    } catch (error) {
        console.error("Project listing failed:", error);

        return Response.json(
            { success: false, message: "Unable to retrieve projects." },
            { status: 500 }
        );
    }
}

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

        const validation = createProjectSchema.safeParse(body);

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message,
                },
                { status: 400 }
            );
        }

        const project = await createProject(
            auth.session.user.id,
            validation.data
        );

        return Response.json(
            {
                success: true,
                message: "Project created successfully.",
                data: project,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Project creation failed:", error);

        return Response.json(
            { success: false, message: "Unable to create project." },
            { status: 500 }
        );
    }
}