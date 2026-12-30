import mongoose from "mongoose";
import { getEnv } from "../env";

const MONGODB_CONNECTION_TIMEOUT = 10_000;

type MongooseCache = {
    conn: typeof mongoose | null,
    promise: Promise<typeof mongoose> | null
};

declare global {
    var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? {
    conn: null,
    promise: null
};

global.mongooseCache = cached;


export async function connectDB() {
    if (cached.conn) {
        return cached.conn;
    }

    if (!cached.promise) {
        const { MONGODB_URI, MONGODB_DB } = getEnv();
        cached.promise = mongoose.connect(MONGODB_URI, {
            dbName: MONGODB_DB,
            serverSelectionTimeoutMS: MONGODB_CONNECTION_TIMEOUT,
        }).catch((error: unknown) => {
            cached.promise = null;
            throw error;
        });
    }

    cached.conn = await cached.promise;
    return cached.conn;
}