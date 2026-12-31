"use client"

import { useState, type FormEvent } from "react"
import { authClient } from "@/lib/auth/auth-client"

export function UsernameForm({ currentUsername }: { currentUsername: string }) {
    const [username, setUsername] = useState(currentUsername)
    const [message, setMessage] = useState("")
    const [loading, setLoading] = useState(false)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage("")
        setLoading(true)

        try {
            const result = await authClient.updateUser({
                username: username,
                displayUsername: username,
            });
            if (result.error) {
                setMessage(result.error.message || "Username update failed.")
                return;
            }
            setMessage("Username Updated Sucessfully.")
        } catch {
            setMessage("Something went wrong.")
        } finally {
            setLoading(false);
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-3">
            <label htmlFor="new-username">Username</label>

            <input
                id="new-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                minLength={3}
                maxLength={30}
                pattern="[a-zA-Z][a-zA-Z0-9_]{2,29}"
                required
                className="w-full rounded-md border p-2"
            />

            <button
                type="submit"
                disabled={loading || username === currentUsername}
                className="rounded-md bg-black px-4 py-2 text-white disabled:opacity-50"
            >
                {loading ? "Updating..." : "Update username"}
            </button>

            {message && <p role="status">{message}</p>}

            <p className="text-sm text-gray-500">
                Username changes are limited to once every 30 days after your first change.
            </p>
        </form>
    )

}