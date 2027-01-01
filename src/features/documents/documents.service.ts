import { Types } from "mongoose";

import { connectDB } from "@/lib/db/mongoose";
import { Document as DocumentModel } from "@/models/Document.model";
import { ProjectMember } from "@/models/ProjectMember.model";
import { AuditEvent } from "@/models/AuditEvent.model";

export class DocumentError extends Error {
    constructor(message: string, public status: number) {
        super(message);
        this.name = "DocumentError";
    }
}

function validId(value: string) {
    return /^[a-f\d]{24}$/i.test(value);
}

function escapeRegex(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getProjectAccess(projectId: string, userId: string) {
    if (!validId(projectId) || !validId(userId)) {
        throw new DocumentError("Invalid project or user ID.", 400);
    }

    const member = await ProjectMember.findOne({
        projectId: new Types.ObjectId(projectId),
        userId: new Types.ObjectId(userId),
    }).select("role");

    if (!member) {
        throw new DocumentError("Project not found.", 404);
    }

    return member;
}

function requireEditor(role: string) {
    if (!["owner", "admin", "developer"].includes(role)) {
        throw new DocumentError(
            "You do not have permission to modify project documents.",
            403
        );
    }
}

function requireDocumentAdmin(role: string) {
    if (!["owner", "admin"].includes(role)) {
        throw new DocumentError(
            "Only project owners and admins can delete documents.",
            403
        );
    }
}

async function writeDocumentAudit(
    actorId: string,
    projectId: string,
    action: string,
    documentId: string,
    metadata: Record<string, unknown> = {}
) {
    try {
        await AuditEvent.create({
            actorId: new Types.ObjectId(actorId),
            action,
            category: "project",
            targetType: "document",
            targetId: documentId,
            projectId: new Types.ObjectId(projectId),
            metadata,
        });
    } catch {
        console.error("Document audit event failed.");
    }
}

function serializeDocument(document: {
    _id: Types.ObjectId;
    title: string;
    type: string;
    content: string;
    createdBy: Types.ObjectId;
    updatedBy: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
    __v: number;
}) {
    return {
        id: document._id.toString(),
        title: document.title,
        type: document.type,
        content: document.content,
        createdBy: document.createdBy.toString(),
        updatedBy: document.updatedBy.toString(),
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
        version: document.__v,
    };
}

export async function createDocument(
    userId: string,
    projectId: string,
    input: {
        title: string;
        type: "readme" | "setup_guide" | "notes" | "custom";
        content: string;
    }
) {
    await connectDB();

    const member = await getProjectAccess(projectId, userId);
    requireEditor(member.role);

    const document = await DocumentModel.create({
        projectId: new Types.ObjectId(projectId),
        title: input.title,
        type: input.type,
        content: input.content,
        createdBy: new Types.ObjectId(userId),
        updatedBy: new Types.ObjectId(userId),
    });

    await writeDocumentAudit(
        userId,
        projectId,
        "document_created",
        document._id.toString(),
        { type: document.type }
    );

    return serializeDocument(document);
}

export async function listDocuments(
    userId: string,
    projectId: string,
    input: {
        q?: string;
        type?: "readme" | "setup_guide" | "notes" | "custom";
        page: number;
        limit: number;
    }
) {
    await connectDB();
    await getProjectAccess(projectId, userId);

    const filter: Record<string, unknown> = {
        projectId: new Types.ObjectId(projectId),
        deletedAt: null,
    };

    if (input.type) {
        filter.type = input.type;
    }

    if (input.q) {
        const search = new RegExp(escapeRegex(input.q), "i");
        filter.$or = [
            { title: search },
            { content: search },
        ];
    }

    const skip = (input.page - 1) * input.limit;

    const [documents, total] = await Promise.all([
        DocumentModel.find(filter)
            .select("-content")
            .sort({ updatedAt: -1 })
            .skip(skip)
            .limit(input.limit)
            .lean(),
        DocumentModel.countDocuments(filter),
    ]);

    return {
        items: documents.map((document) => ({
            id: document._id.toString(),
            title: document.title,
            type: document.type,
            createdBy: document.createdBy.toString(),
            updatedBy: document.updatedBy.toString(),
            createdAt: document.createdAt,
            updatedAt: document.updatedAt,
            version: document.__v,
        })),
        pagination: {
            page: input.page,
            limit: input.limit,
            total,
            totalPages: Math.ceil(total / input.limit),
        },
    };
}

export async function getDocument(
    userId: string,
    projectId: string,
    documentId: string
) {
    await connectDB();
    await getProjectAccess(projectId, userId);

    if (!validId(documentId)) {
        throw new DocumentError("Invalid document ID.", 400);
    }

    const document = await DocumentModel.findOne({
        _id: new Types.ObjectId(documentId),
        projectId: new Types.ObjectId(projectId),
        deletedAt: null,
    });

    if (!document) {
        throw new DocumentError("Document not found.", 404);
    }

    return serializeDocument(document);
}

export async function updateDocument(
    userId: string,
    projectId: string,
    documentId: string,
    input: {
        title?: string;
        type?: "readme" | "setup_guide" | "notes" | "custom";
        content?: string;
        version: number;
    }
) {
    await connectDB();

    const member = await getProjectAccess(projectId, userId);
    requireEditor(member.role);

    if (!validId(documentId)) {
        throw new DocumentError("Invalid document ID.", 400);
    }

    const document = await DocumentModel.findOne({
        _id: new Types.ObjectId(documentId),
        projectId: new Types.ObjectId(projectId),
        deletedAt: null,
    });

    if (!document) {
        throw new DocumentError("Document not found.", 404);
    }

    if (document.__v !== input.version) {
        throw new DocumentError(
            "This document has changed since you opened it. Refresh and try again.",
            409
        );
    }

    if (input.title !== undefined) document.title = input.title;
    if (input.type !== undefined) document.type = input.type;
    if (input.content !== undefined) document.content = input.content;

    document.updatedBy = new Types.ObjectId(userId);

    try {
        await document.save();
    } catch (error) {
        if (
            error instanceof Error &&
            error.name === "VersionError"
        ) {
            throw new DocumentError(
                "Another user updated this document. Refresh and try again.",
                409
            );
        }

        throw error;
    }

    await writeDocumentAudit(
        userId,
        projectId,
        "document_updated",
        document._id.toString(),
        { type: document.type }
    );

    return serializeDocument(document);
}

export async function deleteDocument(userId: string, projectId: string, documentId: string) {
    await connectDB();

    const member = await getProjectAccess(projectId, userId);
    requireDocumentAdmin(member.role);

    if (!validId(documentId)) {
        throw new DocumentError("Invalid document ID.", 400);
    }

    const document = await DocumentModel.findOneAndUpdate(
        {
            _id: new Types.ObjectId(documentId),
            projectId: new Types.ObjectId(projectId),
            deletedAt: null,
        },
        {
            $set: {
                deletedAt: new Date(),
                updatedBy: new Types.ObjectId(userId),
            },
            $inc: { __v: 1 },
        },
        { new: true }
    ).select("_id type");

    if (!document) {
        throw new DocumentError("Document not found.", 404);
    }

    await writeDocumentAudit(
        userId,
        projectId,
        "document_deleted",
        document._id.toString(),
        { type: document.type }
    );

    return {
        id: document._id.toString(),
        deleted: true,
    };
}