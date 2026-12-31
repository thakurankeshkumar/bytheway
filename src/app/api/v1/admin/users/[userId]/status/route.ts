import { headers } from "next/headers";

import { requirePlatformRole } from "@/lib/auth/authorization";
import { updateUserStatusSchema } from "@/features/admin/admin.schema";
import { changeUserStatus } from "@/features/admin/admin.service";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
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

    const { userId } = await context.params;

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return Response.json(
        { success: false, message: "Invalid JSON body." },
        { status: 400 }
      );
    }

    const validation = updateUserStatusSchema.safeParse(body);

    if (!validation.success) {
      return Response.json(
        {
          success: false,
          message: validation.error.issues[0]?.message,
        },
        { status: 400 }
      );
    }

    const result = await changeUserStatus(
      auth.session.user.id,
      userId,
      validation.data.status
    );

    if (!result.success) {
      const status =
        result.reason === "not_found" ? 404 :
        result.reason === "invalid_id" ? 400 :
        403;

      return Response.json(
        {
          success: false,
          message: {
            invalid_id: "Invalid user ID.",
            self_action: "You cannot change your own account status.",
            not_found: "User not found.",
            protected_account: "The Super Admin account is protected.",
          }[result.reason],
        },
        { status }
      );
    }

    return Response.json({
      success: true,
      message: result.changed
        ? "User account status updated."
        : "User already has this status.",
      data: result,
    });
  } catch (error) {
    console.error("Admin user status update failed:", error);

    return Response.json(
      { success: false, message: "Unable to update user status." },
      { status: 500 }
    );
  }
}
