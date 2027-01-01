import { headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth/authorization";
import { updateDocumentSchema } from "@/features/documents/documents.schema";
import { getDocument, updateDocument, deleteDocument, DocumentError, } from "@/features/documents/documents.service";

type RouteContext = {
    params: Promise<{
        projectId: string;
        documentId: string;
    }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, documentId } = await context.params;

        const document = await getDocument(
            auth.session.user.id,
            projectId,
            documentId
        );

        return NextResponse.json({
            success: true,
            data: document,
        });
    } catch (error) {
        if (error instanceof DocumentError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Get document failed.");

        return NextResponse.json(
            { success: false, message: "Unable to retrieve document." },
            { status: 500 }
        );
    }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, documentId } = await context.params;

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        const parsed = updateDocumentSchema.safeParse(body);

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

        const document = await updateDocument(
            auth.session.user.id,
            projectId,
            documentId,
            parsed.data
        );

        return NextResponse.json({
            success: true,
            data: document,
        });
    } catch (error) {
        if (error instanceof DocumentError) {
            return NextResponse.json(
                { success: false, message: error.message },
                { status: error.status }
            );
        }

        console.error("Update document failed.");

        return NextResponse.json(
            { success: false, message: "Unable to update document." },
            { status: 500 }
        );
    }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
    try {
        const auth = await requireSession(await headers());

        if (!auth.authorized) {
            return NextResponse.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const { projectId, documentId } = await context.params;

        const result = await deleteDocument(
            auth.session.user.id,
            projectId,
            documentId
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

        console.error("Delete document failed.");

        return NextResponse.json(
            { success: false, message: "Unable to delete document." },
            { status: 500 }
        );
    }
}