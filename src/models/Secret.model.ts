import { Schema, model, models } from "mongoose";

const secretSchema = new Schema({
    projectId: {
        type: Schema.Types.ObjectId,
        ref: "Project",
        required: true,
    },
    environmentId: {
        type: Schema.Types.ObjectId,
        ref: "Environment",
        required: true,
    },
    key: {
        type: String,
        required: true,
        trim: true,
        maxlength: 128
    },
    keyNormalized: {
        type: String,
        required: true,
        uppercase: true,
        trim: true,
    },
    ciphertext: {
        type: String,
        required: true,
        select: false,
    },
    nonce: {
        type: String,
        required: true,
        select: false,
    },
    authTag: {
        type: String,
        required: true,
        select: false,
    },
    wrappedDEK: {
        type: String,
        required: true,
        select: false,
    },
    keyVersion: {
        type: Number,
        required: true,
        min: 1,
        default: 1,
    },
    createdBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
    }
}, { timestamps: true, strict: "throw", collection: "secrets" })


secretSchema.index({ environmentId: 1, keyNormalized: 1 }, { unique: true });
secretSchema.index({ projectId: 1, environmentId: 1 });

export const Secret = models.Secret || model("Secret", secretSchema);