import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

// 시간에 의존하는 테스트의 결과를 실행 환경과 무관하게 고정
process.env.TZ = "Asia/Seoul";

export default defineConfig({
    plugins: [tsconfigPaths(), react()],
    test: {
        environment: "jsdom",
        include: ["__tests__/**/*.test.{ts,tsx}"],
        setupFiles: ["./__tests__/setup.ts"],
        mockReset: true,
        restoreMocks: true,
        unstubEnvs: true,
        unstubGlobals: true,
        env: { TZ: "Asia/Seoul" },
        coverage: {
            provider: "v8",
            include: ["app/**", "components/**", "hooks/**", "utils/**"],
            exclude: ["app/devtools-mcp/**", "**/*.d.ts"],
        },
    },
});
