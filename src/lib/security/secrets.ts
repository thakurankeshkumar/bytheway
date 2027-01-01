import { createCipheriv, createDecipheriv, randomBytes, } from "node:crypto";

import { getEnv } from "@/lib/env";

const ALGORITHM = "aes-256-gcm";
type KeyVersion = 1 | 2;

function getMasterKey(version: KeyVersion): Buffer {
    const env = getEnv();

    const encoded =
        version === 1
            ? env.BYTHEWAY_MASTER_KEY
            : env.BYTHEWAY_MASTER_KEY_V2;

    if (!encoded) {
        throw new Error(`Master key version ${version} is not configured.`);
    }

    const key = Buffer.from(encoded, "base64");

    if (
        key.length !== 32 ||
        key.toString("base64") !== encoded
    ) {
        throw new Error(
            `Master key version ${version} must be valid base64 encoding of exactly 32 bytes.`
        );
    }

    return key;
}

function getActiveKeyVersion(): KeyVersion {
    const version = getEnv().BYTHEWAY_ACTIVE_KEY_VERSION;

    if (version !== 1 && version !== 2) {
        throw new Error("Unsupported active master key version.");
    }

    // Validate the active key before using it.
    getMasterKey(version);

    return version;
}

function encrypt(plaintext: Buffer, key: Buffer, aad: string) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, key, nonce);

    cipher.setAAD(Buffer.from(aad, "utf8"));

    const ciphertext = Buffer.concat([
        cipher.update(plaintext),
        cipher.final(),
    ]);

    return {
        ciphertext: ciphertext.toString("base64"),
        nonce: nonce.toString("base64"),
        authTag: cipher.getAuthTag().toString("base64"),
    };
}

function decrypt(ciphertext: string, nonce: string, authTag: string, key: Buffer, aad: string): Buffer {
    const decipher = createDecipheriv(
        ALGORITHM,
        key,
        Buffer.from(nonce, "base64")
    );

    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(Buffer.from(authTag, "base64"));

    return Buffer.concat([
        decipher.update(Buffer.from(ciphertext, "base64")),
        decipher.final(),
    ]);
}

type WrappedKey = { ciphertext: string; nonce: string; authTag: string; };

function parseWrappedKey(value: string): WrappedKey {
    try {
        const parsed = JSON.parse(
            Buffer.from(value, "base64").toString("utf8")
        ) as WrappedKey;

        if (
            typeof parsed.ciphertext !== "string" ||
            typeof parsed.nonce !== "string" ||
            typeof parsed.authTag !== "string"
        ) {
            throw new Error("Invalid wrapped key structure.");
        }

        return parsed;
    } catch {
        throw new Error("Stored wrapped encryption key is invalid.");
    }
}

export function encryptSecret(plaintext: string, secretContext: string) {
    if (!secretContext) {
        throw new Error("Secret encryption context is required.");
    }

    const keyVersion = getActiveKeyVersion();
    const masterKey = getMasterKey(keyVersion);
    const dataKey = randomBytes(32);

    const encryptedSecret = encrypt(
        Buffer.from(plaintext, "utf8"),
        dataKey,
        `${secretContext}:value`
    );

    const wrappedKey = encrypt(
        dataKey,
        masterKey,
        `${secretContext}:dek:v${keyVersion}`
    );

    return {
        ciphertext: encryptedSecret.ciphertext,
        nonce: encryptedSecret.nonce,
        authTag: encryptedSecret.authTag,
        wrappedDEK: Buffer.from(
            JSON.stringify(wrappedKey),
            "utf8"
        ).toString("base64"),
        keyVersion,
    };
}

export function decryptSecret(
    encrypted: {
        ciphertext: string;
        nonce: string;
        authTag: string;
        wrappedDEK: string;
        keyVersion: number;
    },
    secretContext: string
): string {
    if (encrypted.keyVersion !== 1 && encrypted.keyVersion !== 2) {
        throw new Error(
            `Unsupported encryption key version: ${encrypted.keyVersion}`
        );
    }

    const version = encrypted.keyVersion as KeyVersion;
    const masterKey = getMasterKey(version);
    const wrappedKey = parseWrappedKey(encrypted.wrappedDEK);

    const dataKey = decrypt(
        wrappedKey.ciphertext,
        wrappedKey.nonce,
        wrappedKey.authTag,
        masterKey,
        `${secretContext}:dek:v${version}`
    );

    if (dataKey.length !== 32) {
        throw new Error("Invalid decrypted data encryption key.");
    }

    const plaintext = decrypt(
        encrypted.ciphertext,
        encrypted.nonce,
        encrypted.authTag,
        dataKey,
        `${secretContext}:value`
    );

    return plaintext.toString("utf8");
}

/**
 * Rewraps an existing DEK using a new master key.
 * The encrypted secret value itself is not changed.
 */

export function rotateWrappedDEK(
    wrappedDEK: string,
    secretContext: string,
    oldVersion: number,
    newVersion: number
) {
    if (
        (oldVersion !== 1 && oldVersion !== 2) ||
        (newVersion !== 1 && newVersion !== 2) ||
        oldVersion === newVersion
    ) {
        throw new Error("Invalid key rotation versions.");
    }

    const oldKey = getMasterKey(oldVersion);
    const newKey = getMasterKey(newVersion);
    const oldWrappedKey = parseWrappedKey(wrappedDEK);

    const dataKey = decrypt(
        oldWrappedKey.ciphertext,
        oldWrappedKey.nonce,
        oldWrappedKey.authTag,
        oldKey,
        `${secretContext}:dek:v${oldVersion}`
    );

    if (dataKey.length !== 32) {
        throw new Error("Invalid decrypted data encryption key.");
    }

    const newWrappedKey = encrypt(
        dataKey,
        newKey,
        `${secretContext}:dek:v${newVersion}`
    );

    return {
        wrappedDEK: Buffer.from(
            JSON.stringify(newWrappedKey),
            "utf8"
        ).toString("base64"),
        keyVersion: newVersion,
    };
}