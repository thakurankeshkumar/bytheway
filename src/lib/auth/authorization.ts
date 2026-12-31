import { getActiveSession } from "./session";
export type PlatformRole = "user" | "admin" | "superadmin";

type ActiveSession = NonNullable<Awaited<ReturnType<typeof getActiveSession>>>;

export type AuthorizationResult = | { authorized: true; session: ActiveSession; } | { authorized: false; status: 401 | 403; message: string; };


function isPlatformRole(value: unknown): value is PlatformRole {
    return (value === "user" || value === "admin" || value === "superadmin")
}

/**
 * Checks whether the request has an active authenticated session.
 */
export async function requireSession(
    requestHeaders: Headers
): Promise<AuthorizationResult> {
    const session = await getActiveSession(requestHeaders);

    if (!session) {
        return {
            authorized: false,
            status: 401,
            message: "Authentication required.",
        };
    }

    return {
        authorized: true,
        session,
    };
}


/**
 * Checks whether the authenticated user has an allowed platform role.
 */
export async function requirePlatformRole(
    requestHeaders: Headers,
    allowedRoles: readonly PlatformRole[]
): Promise<AuthorizationResult> {
    const result = await requireSession(requestHeaders);

    if (!result.authorized) {
        return result;
    }

    const userRole: unknown = result.session.user.systemRole;

    if (
        !isPlatformRole(userRole) ||
        !allowedRoles.includes(userRole)
    ) {
        return {
            authorized: false,
            status: 403,
            message: "You do not have permission to perform this action.",
        };
    }

    return result;
}