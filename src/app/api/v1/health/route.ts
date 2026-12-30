import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/mongoose";

export const runtime = "nodejs"

export async function GET() {
    try {
        await connectDB();
        return NextResponse.json({
            success: true,
            data: {
                application: "Stackline",
                database: mongoose.connection.readyState === 1 ? "Connected" : "Disconnected",
            },
            message: "Health Check Sucessful!",
        }, { status: 200 })
    } catch {
        return NextResponse.json({
            success: false,
            error: {
                code: "DATABASE_UNAVAILABLE",
                message: "Database connection failed"
            },
        }, { status: 503 });
    }
}