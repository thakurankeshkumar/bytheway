import { createCipheriv, createDecipheriv, randomBytes, } from "node:crypto";

import { getEnv } from "@/lib/env";

const ALGORITHM = "aes-256-gcm";
const KEY_VERSION = 1;

function getMasterKey(): Buffer {
    const encoded = getEnv().BYTHEWAY_MASTER_KEY;
    const key = Buffer.from(encoded, "base64");

    if (key.length !== 32) {
        throw new Error(
            "BYTHEWAY_MASTER_KEY must decode to exactly 32 bytes."
        );
    }

    return key;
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
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(nonce, "base64"));

    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(Buffer.from(authTag, "base64"));

    return Buffer.concat([
        decipher.update(Buffer.from(ciphertext, "base64")),
        decipher.final(),
    ]);
}

export function encryptSecret(plaintext: string, secretContext: string) {
    if (!secretContext) {
        throw new Error("Secret encryption context is required.");
    }

    const masterKey = getMasterKey();
    const dataKey = randomBytes(32);

    // Encrypt the actual secret with its individual DEK.
    const encryptedSecret = encrypt(
        Buffer.from(plaintext, "utf8"),
        dataKey,
        `${secretContext}:value`
    );

    // Wrap the DEK using the application master key.
    const wrappedKey = encrypt(
        dataKey,
        masterKey,
        `${secretContext}:dek:v${KEY_VERSION}`
    );

    // Store the wrapped DEK as a single base64-encoded JSON value.
    const wrappedDEK = Buffer.from(
        JSON.stringify(wrappedKey),
        "utf8"
    ).toString("base64");

    return {
        ciphertext: encryptedSecret.ciphertext,
        nonce: encryptedSecret.nonce,
        authTag: encryptedSecret.authTag,
        wrappedDEK,
        keyVersion: KEY_VERSION,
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
    if (encrypted.keyVersion !== KEY_VERSION) {
        throw new Error(
            `Unsupported encryption key version: ${encrypted.keyVersion}`
        );
    }

    const masterKey = getMasterKey();

    const wrappedKey = JSON.parse(
        Buffer.from(encrypted.wrappedDEK, "base64").toString("utf8")
    ) as {
        ciphertext: string;
        nonce: string;
        authTag: string;
    };

    const dataKey = decrypt(
        wrappedKey.ciphertext,
        wrappedKey.nonce,
        wrappedKey.authTag,
        masterKey,
        `${secretContext}:dek:v${KEY_VERSION}`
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