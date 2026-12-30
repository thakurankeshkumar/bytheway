import { Schema, model, models } from "mongoose";

const appSettingSchema = new Schema({
    key: {
        type: String,
        required: true,
        unique: true,
        trim: true,
    },
    value: {
        type: Schema.Types.Mixed,
        required: true,
    },
    description: {
        type: String,
        default: "",
        maxlength: 500,
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: "User",
        default: null,
    }
}, { timestamps: true, strict: "throw", })

export const AppSetting = models.AppSetting || model("AppSetting", appSettingSchema);