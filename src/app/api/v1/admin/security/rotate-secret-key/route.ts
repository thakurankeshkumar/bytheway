import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { requirePlatformRole } from "@/lib/auth/authorization";
import {
    KeyRotationError,
    rotateSecretMasterKey,
} from "@/features/secrets/rotation.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
    try {
        const auth = await requirePlatformRole(
            await headers(),
            ["superadmin"]
        );

        if (!auth.authorized) {
            return NextResponse.json(
                {
                    success: false,
                    message: auth.message,
                },
                { status: auth.status }
            );
        }

        const result = await rotateSecretMasterKey(
            auth.session.user.id
        );

        return NextResponse.json({
            success: true,
            data: result,
        });
    } catch (error) {
        if (error instanceof KeyRotationError) {
            return NextResponse.json(
                {
                    success: false,
                    message: error.message,
                },
                { status: error.status }
            );
        }

        console.error("Master key rotation failed.");

        return NextResponse.json(
            {
                success: false,
                message: "Master key rotation failed.",
            },
            { status: 500 }
        );
    }
}
