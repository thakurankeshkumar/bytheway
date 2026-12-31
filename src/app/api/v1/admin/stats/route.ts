
import { headers } from "next/headers";

import { requirePlatformRole } from "@/lib/auth/authorization";
import { getPlatformStats } from "@/features/admin/admin.service";

export const runtime = "nodejs";

export async function GET() {
    try {
        const auth = await requirePlatformRole(
            await headers(),
            ["superadmin"]
        );

        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            );
        }

        const stats = await getPlatformStats();

        return Response.json({
            success: true,
            data: stats,
        });
    } catch (error) {
        console.error("Admin statistics failed:", error);

        return Response.json(
            { success: false, message: "Unable to retrieve platform statistics." },
            { status: 500 }
        );
    }
}
