import Link from "next/link";
import { LoginForm } from "@/features/auth/components/LoginForm";

export default function LoginPage() {
    return (
        <main className="mx-auto max-w-md space-y-6 p-6">
            <div>
                <h1 className="text-3xl font-bold">Welcome back</h1>
                <p className="mt-2 text-gray-500">
                    Sign in to your ByTheWay workspace.
                </p>
            </div>
            <LoginForm />
            <p className="text-sm">
                Don&apos;t have an account? <Link href="/register">Create one</Link>
            </p>
        </main>
    )
}