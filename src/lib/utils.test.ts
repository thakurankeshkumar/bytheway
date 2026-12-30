import { describe, it, expect } from "vitest";

function add(a: number, b: number): number {
    return a + b;
}

describe("add function", () => {
    it("should add two numbers", () => {
        expect(add(2, 3)).toBe(5);
    });

    it("should return zero", () => {
        expect(add(0, 0)).toBe(0);
    });
})