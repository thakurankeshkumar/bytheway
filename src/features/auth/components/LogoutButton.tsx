'use client'

import { useState } from "react"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth/auth-client"

export function LogoutButton() {
    const router = useRouter();
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState("")

    async function handleLogout() {
        setLoading(true)
        setError("");
        try {
            const result = await authClient.signOut();
            if (result.error) {
                setError(result.error.message || "Logout failed.");
                return;
            }
            router.replace("/login");
            router.refresh();
        } catch {
            setError("Unable to sign out. Please try again.")
        } finally {
            setLoading(false);
        }
    }

    return (
        <div>
            <button type="button"
                onClick={handleLogout}
                disabled={loading}
                className="rounded-md border px-4 py-2 disabled:opacity-50"
            >
                {loading ? "Signing out..." : "Sign out"}
            </button>
            {error && <p role="alert">{error}</p>}
        </div>
    )
}