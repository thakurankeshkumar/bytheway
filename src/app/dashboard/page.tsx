import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getActiveSession } from "@/lib/auth/session";
import { LogoutButton } from "@/features/auth/components/LogoutButton";
import { UsernameForm } from "@/features/auth/components/UsernameForm";

export default async function DashboardPage() {
    const session = await getActiveSession(await headers());
    if (!session) {
        redirect("/login");
    }
    return (
        <main className="mx-auto max-w-3xl space-y-8 p-6">
            <header className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold">ByTheWay Dashboard</h1>
                    <p className="text-gray-500">
                        Your development workspace.
                    </p>
                </div>

                <LogoutButton />
            </header>

            <section className="rounded-lg border p-5">
                <h2 className="text-xl font-semibold">Your account</h2>

                <p className="mt-3">
                    Name: {session.user.name}
                </p>

                <p>
                    Email: {session.user.email}
                </p>

                <p>
                    Username: @{session.user.username}
                </p>

                <p>
                    Account status: {session.user.status}
                </p>

                <p>
                    Platform role: {session.user.systemRole}
                </p>
            </section>

            <section className="rounded-lg border p-5">
                <h2 className="mb-4 text-xl font-semibold">
                    Update username
                </h2>

                <UsernameForm
                    currentUsername={session.user.username ?? ""}
                />
            </section>
        </main>
    )
}