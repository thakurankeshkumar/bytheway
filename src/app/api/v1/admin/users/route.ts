import { headers } from "next/headers";

import { requirePlatformRole } from "@/lib/auth/authorization";
import { adminUserListSchema } from "@/features/admin/admin.schema";
import { listPlatformUsers } from "@/features/admin/admin.service";

export const runtime = "nodejs";

export async function GET(request: Request) {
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

    const url = new URL(request.url);

    const validation = adminUserListSchema.safeParse({
      q: url.searchParams.get("q") ?? undefined,
      page: url.searchParams.get("page") ?? 1,
      limit: url.searchParams.get("limit") ?? 20,
    });

    if (!validation.success) {
      return Response.json(
        {
          success: false,
          message: validation.error.issues[0]?.message,
        },
        { status: 400 }
      );
    }

    const result = await listPlatformUsers(
      validation.data.q,
      validation.data.page,
      validation.data.limit
    );

    return Response.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("Admin user listing failed:", error);

    return Response.json(
      { success: false, message: "Unable to retrieve users." },
      { status: 500 }
    );
  }
}
