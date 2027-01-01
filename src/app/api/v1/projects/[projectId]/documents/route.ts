import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth/authorization";
import { createDocumentSchema, listDocumentsSchema, } from "@/features/documents/documents.schema";
import { createDocument, listDocuments, DocumentError, } from "@/features/documents/documents.service";

type RouteContext = {
    params: Promise<{ projectId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId } = await context.params;

        const parsed = listDocumentsSchema.safeParse({
            q: request.nextUrl.searchParams.get("q") ?? undefined,
            type: request.nextUrl.searchParams.get("type") ?? undefined,
            page: request.nextUrl.searchParams.get("page") ?? undefined,
            limit: request.nextUrl.searchParams.get("limit") ?? undefined,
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

        const result = await listDocuments(
            auth.session.user.id,
            projectId,
            parsed.data
        );

        return NextResponse.json({
            success: true,
            data: result,
        });
    } catch (error) {
        if (error instanceof DocumentError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("List documents failed.");

        return NextResponse.json(
            { success: false, message: "Unable to list documents." },
            { status: 500 }
        );
    }
}

export async function POST(request: NextRequest, context: RouteContext) {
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

        const parsed = createDocumentSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid document data.",
                    errors: parsed.error.flatten(),
                },
                { status: 400 }
            );
        }

        const document = await createDocument(
            auth.session.user.id,
            projectId,
            parsed.data
        );

        return NextResponse.json(
            { success: true, data: document },
            { status: 201 }
        );
    } catch (error) {
        if (error instanceof DocumentError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Create document failed.");

        return NextResponse.json(
            { success: false, message: "Unable to create document." },
            { status: 500 }
        );
    }
}