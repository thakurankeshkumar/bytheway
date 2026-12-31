'use client'

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth/auth-client"

export function RegisterForm() {
    const router = useRouter();

    const [name, setName] = useState("")
    const [email, setEmail] = useState("")
    const [username, setUsername] = useState("")
    const [password, setPassword] = useState("")
    const [error, setError] = useState("")
    const [loading, setLoading] = useState(false)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            const result = await authClient.signUp.email({
                name,
                email,
                username,
                password
            });
            if (result.error) {
                setError(result.error.message || "Registration Failed");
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
                <label htmlFor="name">Full Name</label>
                <input
                    type="text"
                    id="name"
                    value={name}
                    onChange={(e) => { setName(e.target.value) }}
                    required
                    maxLength={60}
                    autoComplete="name"
                    className="w-full rounded-md border p-2"
                />
            </div>

            <div>
                <label htmlFor="email">Email</label>
                <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="w-full rounded-md border p-2"
                />
            </div>

            <div>
                <label htmlFor="username">Username</label>
                <input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    minLength={3}
                    maxLength={30}
                    pattern="[a-zA-Z][a-zA-Z0-9_]{2,29}"
                    autoComplete="username"
                    className="w-full rounded-md border p-2"
                />
                <p className="text-sm text-gray-500">
                    3 to 30 characters. Letters, numbers and underscores.
                </p>
            </div>

            <div>
                <label htmlFor="password">Password</label>
                <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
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
                {loading ? "Creating account..." : "Create account"}
            </button>
        </form>
    )
}