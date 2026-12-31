import { connectDB } from "@/lib/db/mongoose";
import { User } from "@/models/User.model";



function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getMyProfile(userId: string) {
    await connectDB();
    const user = await User.findById(userId).select("_id displayName email username displayUsername avatarUrl emailVerified systemRole status createdAt").lean();

    if (!user || user.status !== "active") {
        return null
    }
    return {
        id: user._id.toString(),
        displayName: user.displayName,
        email: user.email,
        username: user.username,
        displayUsername: user.displayUsername ?? user.username,
        avatarUrl: user.avatarUrl,
        emailVerified: user.emailVerified,
        systemRole: user.systemRole,
        status: user.status,
        createdAt: user.createdAt,
    };
}


export async function searchCollaborators(currentUserId: string, searchQuery: string) {
    await connectDB();
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const safeQuery = escapeRegex(normalizedQuery);
    const expression = new RegExp(safeQuery, "i");

    const users = await User.find({
        _id: { $ne: currentUserId },
        status: "active",
        $or: [
            { username: expression },
            { displayName: expression },
            { displayUsername: expression },
        ],
    })
        .select("_id displayName username displayUsername avatarUrl")
        .sort({ username: 1 })
        .limit(20)
        .lean();

    return users.map((user) => ({
        id: user._id.toString(),
        displayName: user.displayName,
        username: user.username,
        displayUsername: user.displayUsername ?? user.username,
        avatarUrl: user.avatarUrl,
    }));
}