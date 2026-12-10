import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { getReactDevtoolsRegisterScript } from "@/utils/getReactDevtoolsRegisterScript";

vi.mock("node:fs", () => ({
    readFileSync: vi.fn(),
}));

describe("getReactDevtoolsRegisterScript", () => {
    it("register.js 를 utf8 로 읽는가?", () => {
        vi.mocked(readFileSync).mockReturnValue("const a = 1;");

        getReactDevtoolsRegisterScript();

        const [filePath, encoding] = vi.mocked(readFileSync).mock.calls[0];
        expect(String(filePath)).toMatch(
            /node_modules[\\/]react-devtools-cdt-mcp[\\/]dist[\\/]register\.js$/,
        );
        expect(encoding).toBe("utf8");
    });

    it("본문을 IIFE 로 감싼 classic script 문자열을 반환하는가?", () => {
        vi.mocked(readFileSync).mockReturnValue("const a = 1;");

        const script = getReactDevtoolsRegisterScript();

        expect(script).toBe(";(() => {\nconst a = 1;\n})();");
    });

    it("ESM export 구문 줄은 제거하는가?", () => {
        vi.mocked(readFileSync).mockReturnValue(
            "const a = 1;\nexport { a };\n",
        );

        const script = getReactDevtoolsRegisterScript();

        expect(script).not.toContain("export");
        expect(script).toContain("const a = 1;");
    });

    it("파일을 읽지 못하면 에러를 그대로 던지는가?", () => {
        vi.mocked(readFileSync).mockImplementation(() => {
            throw new Error("ENOENT");
        });

        expect(() => getReactDevtoolsRegisterScript()).toThrow("ENOENT");
    });
});
