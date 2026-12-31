import { headers } from "next/headers";
import { requireSession } from "@/lib/auth/authorization";
import { userSearchSchema } from "@/features/users/users.schema";
import { searchCollaborators } from "@/features/users/users.service";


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

        const validation = userSearchSchema.safeParse({
            q: url.searchParams.get("q") ?? "",
        });

        if (!validation.success) {
            return Response.json(
                {
                    success: false,
                    message: validation.error.issues[0]?.message ?? "Invalid search.",
                },
                { status: 400 }
            );
        }

        const users = await searchCollaborators(
            auth.session.user.id,
            validation.data.q
        );

        return Response.json({
            success: true,
            data: users,
            count: users.length,
        });
    } catch (error) {
        console.error("GET /api/v1/users/search failed:", error);

        return Response.json(
            { success: false, message: "Unable to search users." },
            { status: 500 }
        );
    }
}