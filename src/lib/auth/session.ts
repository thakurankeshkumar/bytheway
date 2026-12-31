import { auth } from "@/lib/auth/auth";

export async function getActiveSession(requestHeaders: Headers) {
    const session = await auth.api.getSession({
        headers: requestHeaders,
    })

    if (!session || session.user.status !== "active") {
        return null
    }

    return session
}