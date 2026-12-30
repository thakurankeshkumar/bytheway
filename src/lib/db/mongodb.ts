import { MongoClient } from "mongodb";
import { getEnv } from "../env";

const env = getEnv();

declare global {
    var stacklineMongoClient: MongoClient | undefined;
}

const mongoClient = globalThis.stacklineMongoClient ?? new MongoClient(env.MONGODB_URI, {
    maxPoolSize: 10,
});

if (process.env.NODE_ENV !== "production") {
    globalThis.stacklineMongoClient = mongoClient;
}

export const mongoDb = mongoClient.db(env.MONGODB_DB);
export { mongoClient };