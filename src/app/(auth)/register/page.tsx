import Link from "next/link";
import { RegisterForm } from "@/features/auth/components/RegisterForm";

export default function RegisterPage() {
    return (
        <main className="mx-auto max-w-md space-y-6 p-6">
            <div>
                <h1 className="text-3xl font-bold">Create your ByTheWay account</h1>
                <p className="mt-2 text-gray-500">
                    Your projects, documentation and development workspace in one place.
                </p>
            </div>
            <RegisterForm />
            <p className="text-sm">
                Already have an account? <Link href="/login">Sign in</Link>
            </p>
        </main>
    )
}