"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/auth-client";

export function LoginForm() {
    const router = useRouter();

    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);


    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            const result = identifier.includes("@")
                ? await authClient.signIn.email({
                    email: identifier.trim().toLowerCase(),
                    password,
                })
                : await authClient.signIn.username({
                    username: identifier.trim(),
                    password,
                });

            if (result.error) {
                setError(result.error.message || "Login failed.");
                return;
            }

            router.replace("/dashboard");
            router.refresh();
        } catch {
            setError("Something went wrong. Please try again.");
        } finally {
            setLoading(false);
        }
    }
    return (
        <form onSubmit={handleSubmit} className="space-y-4">

            <div>
                <label htmlFor="identifier">Email or username</label>
                <input
                    id="identifier"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                    autoComplete="username"
                    className="w-full rounded-md border p-2"
                />
            </div>

            <div>
                <label htmlFor="password">Password</label>
                <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="w-full rounded-md border p-2"
                />
            </div>

            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}

            <button
                type="submit"
                disabled={loading}
                className="w-full rounded-md bg-black p-2 text-white disabled:opacity-50"
            >
                {loading ? "Signing in..." : "Sign in"}
            </button>
        </form>
    )
}