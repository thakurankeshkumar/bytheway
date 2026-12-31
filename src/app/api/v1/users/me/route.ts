import { headers } from "next/headers";
import { requireSession } from "@/lib/auth/authorization";
import { getMyProfile } from "@/features/users/users.service";
import { success } from "zod";
import { error } from "console";

export const runtime = "nodejs"

export async function GET() {
    try {
        const auth = await requireSession(await headers())
        if (!auth.authorized) {
            return Response.json(
                { success: false, message: auth.message },
                { status: auth.status }
            )
        }

        const user = await getMyProfile(auth.session.user.id)

        if (!user) {
            return Response.json(
                { success: false, message: "User account not found or inactive." },
                { status: 403 }
            );
        }
        return Response.json({ success: true, data: user })
    } catch (error) {
        console.error("GET /api/v1/users/me failed: ", error)
        return Response.json(
            { success: true, message: "Unable to retrive user profile." },
            { status: 500 }
        )
    }
}