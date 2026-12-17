import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// 시간에 의존하는 테스트의 결과를 실행 환경과 무관하게 고정
process.env.TZ = "Asia/Seoul";

export default defineConfig({
    plugins: [react()],
    resolve: {
        tsconfigPaths: true,
    },
    test: {
        environment: "jsdom",
        pool: "vmThreads",
        include: ["__tests__/**/*.test.{ts,tsx}"],
        setupFiles: ["./__tests__/setup.ts"],
        mockReset: true,
        restoreMocks: true,
        unstubEnvs: true,
        unstubGlobals: true,
        env: { TZ: "Asia/Seoul" },
        coverage: {
            provider: "v8",
            include: [
                "src/app/**",
                "src/components/**",
                "src/hooks/**",
                "src/utils/**",
            ],
            exclude: ["src/app/devtools-mcp/**", "**/*.d.ts"],
        },
    },
});
