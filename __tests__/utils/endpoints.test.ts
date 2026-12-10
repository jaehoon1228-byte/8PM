import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatHistoryDto, FileMetadataDto } from "@/types/dashboard";
import {
    ENDPOINTS,
    formatFileSize,
    formatTime,
    reviveUploadedFile,
    reviveUploadedFileMap,
    serializeUploadedFile,
    toChatSession,
    toMessageFromAsk,
    toMessageFromHistory,
    toUploadedFile,
    toUserInfo,
} from "@/utils/endpoints";

describe("ENDPOINTS", () => {
    it("정적 경로는 백엔드 API 경로 문자열인가?", () => {
        expect(ENDPOINTS.refresh).toBe("/api/v1/jwt/refresh");
        expect(ENDPOINTS.logout).toBe("/api/v1/logout");
        expect(ENDPOINTS.me).toBe("/api/v1/users/me");
        expect(ENDPOINTS.chatSessions).toBe("/api/v1/chat/sessions");
        expect(ENDPOINTS.files).toBe("/api/v1/files");
    });

    it("동적 경로는 식별자를 URL 인코딩하여 넣는가?", () => {
        expect(ENDPOINTS.deleteSession("a/b c")).toBe(
            "/api/v1/chat/sessions/a%2Fb%20c",
        );
        expect(ENDPOINTS.chatHistories("abc")).toBe(
            "/api/v1/chat/sessions/abc/histories",
        );
        expect(ENDPOINTS.askToLlm("abc")).toBe("/api/v1/chat/sessions/abc/ask");
        expect(ENDPOINTS.deleteFile("f 1")).toBe("/api/v1/files/f%201");
        expect(ENDPOINTS.deleteUser(20260041)).toBe("/api/v1/users/20260041");
    });
});

describe("BACKEND_BASE_URL", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
    });

    it("환경변수 NEXT_PUBLIC_BACKEND_HOST 가 있으면 그 값을 사용하는가?", async () => {
        vi.stubEnv("NEXT_PUBLIC_BACKEND_HOST", "https://api.example.test");
        vi.resetModules();

        const mod = await import("@/utils/endpoints");

        expect(mod.BACKEND_BASE_URL).toBe("https://api.example.test");
    });

    it("환경변수가 없으면 localhost:8080 을 기본값으로 사용하는가?", async () => {
        const original = process.env.NEXT_PUBLIC_BACKEND_HOST;
        delete process.env.NEXT_PUBLIC_BACKEND_HOST;
        try {
            vi.resetModules();
            const mod = await import("@/utils/endpoints");

            expect(mod.BACKEND_BASE_URL).toBe("http://localhost:8080");
        } finally {
            if (original !== undefined) {
                process.env.NEXT_PUBLIC_BACKEND_HOST = original;
            }
        }
    });
});

describe("formatTime", () => {
    /** 구현과 동일한 옵션으로 시각 문자열을 만듭니다 (로케일 의존 문자열을 하드코딩하지 않기 위함). */
    function expected(zdt: Temporal.ZonedDateTime): string {
        return zdt.toLocaleString(undefined, {
            hour: "2-digit",
            minute: "2-digit",
        });
    }

    it("ZonedDateTime 을 HH:mm 형식 로케일 문자열로 변환하는가?", () => {
        const zdt = Temporal.ZonedDateTime.from(
            "2026-01-01T09:05:00+09:00[Asia/Seoul]",
        );

        const result = formatTime(zdt);

        expect(result).toBe(expected(zdt));
        expect(result).toContain("05");
    });

    it("ISO 문자열은 현재 타임존 기준 시각으로 변환해 표시하는가?", () => {
        const value = "2026-01-01T00:05:00Z"; // KST 09:05
        const zdt =
            Temporal.Instant.from(value).toZonedDateTimeISO("Asia/Seoul");

        expect(formatTime(value)).toBe(expected(zdt));
        expect(formatTime(value)).toContain("05");
    });

    it("값이 없거나 잘못되면 현재 시각을 표시하는가?", () => {
        expect(formatTime()).toMatch(/\d/);
        expect(formatTime("잘못된 값")).toMatch(/\d/);
    });
});

describe("formatFileSize", () => {
    it("바이트 수를 MB 소수점 한 자리 문자열로 변환하는가?", () => {
        expect(formatFileSize(2.4 * 1024 * 1024)).toBe("2.4MB");
        expect(formatFileSize(0)).toBe("0.0MB");
        expect(formatFileSize(1024 * 1024)).toBe("1.0MB");
    });
});

describe("toUserInfo", () => {
    it("생성일 문자열을 ZonedDateTime 으로 변환하는가?", () => {
        const result = toUserInfo({
            companyId: 10,
            employeeId: 20260041,
            username: "홍길동",
            email: "a@b.com",
            role: "ROLE_MANAGER",
            createdAt: "2026-06-09T09:00:00",
        });

        expect(result.createdAt).toBeDefined();
        expect(result.createdAt?.toPlainDateTime().toString()).toBe(
            "2026-06-09T09:00:00",
        );
        expect(result.username).toBe("홍길동");
    });

    it("생성일이 없으면 createdAt 은 undefined 인가?", () => {
        const result = toUserInfo({
            companyId: 10,
            employeeId: 1,
            username: "a",
            email: "a@b.com",
            role: "ROLE_USER",
        });

        expect(result.createdAt).toBeUndefined();
    });
});

describe("업로드 파일 직렬화", () => {
    it("serializeUploadedFile 은 uploadedAt 을 ISO 문자열로 바꾸는가?", () => {
        const uploadedAt = Temporal.ZonedDateTime.from(
            "2026-01-01T09:00:00+09:00[Asia/Seoul]",
        );
        const serialized = serializeUploadedFile({
            id: "f1",
            name: "a.pdf",
            size: "1.0MB",
            uploadedAt,
        });

        expect(serialized.uploadedAt).toBe(uploadedAt.toString());
    });

    it("reviveUploadedFile 은 ISO 문자열을 ZonedDateTime 으로 되돌리는가?", () => {
        const revived = reviveUploadedFile({
            id: "f1",
            name: "a.pdf",
            size: "1.0MB",
            uploadedAt: "2026-01-01T00:00:00Z",
        });

        expect(revived.uploadedAt?.epochMilliseconds).toBe(
            Date.parse("2026-01-01T00:00:00Z"),
        );
    });

    it("직렬화 후 복원하면 시각 값이 보존되는가?", () => {
        const original = Temporal.ZonedDateTime.from(
            "2026-03-04T05:06:07+09:00[Asia/Seoul]",
        );
        const revived = reviveUploadedFile(
            serializeUploadedFile({
                id: "f",
                name: "n",
                size: "s",
                uploadedAt: original,
            }),
        );

        expect(revived.uploadedAt?.epochMilliseconds).toBe(
            original.epochMilliseconds,
        );
    });

    it("uploadedAt 이 없거나 잘못되면 복원 결과는 undefined 인가?", () => {
        expect(
            reviveUploadedFile({ id: "f", name: "n", size: "s" }).uploadedAt,
        ).toBeUndefined();
        expect(
            reviveUploadedFile({
                id: "f",
                name: "n",
                size: "s",
                uploadedAt: "잘못된 값",
            }).uploadedAt,
        ).toBeUndefined();
    });

    it("reviveUploadedFileMap 은 키를 숫자로 바꾸고 각 파일을 복원하는가?", () => {
        const result = reviveUploadedFileMap({
            20260041: [
                {
                    id: "f1",
                    name: "a",
                    size: "1",
                    uploadedAt: "2026-01-01T00:00:00Z",
                },
            ],
        });

        expect(Object.keys(result)).toEqual(["20260041"]);
        expect(result[20260041][0].id).toBe("f1");
        expect(result[20260041][0].uploadedAt).toBeDefined();
    });
});

describe("toChatSession", () => {
    it("대화방 응답을 미로드 상태의 ChatSession 으로 변환하는가?", () => {
        const result = toChatSession({
            sessionId: "s1",
            companyId: 10,
            employeeId: 1,
            sessionTitle: "제목",
            createdAt: "2026-01-01T00:00:00",
        });

        expect(result).toEqual({
            id: "s1",
            title: "제목",
            messages: [],
            isLoaded: false,
        });
    });
});

describe("메시지 변환", () => {
    const history: ChatHistoryDto = {
        chatId: "c1",
        message: "질문입니다",
        recordedAt: "2026-01-01T00:00:00",
        role: "user",
    };

    it("histories DTO 의 user 역할은 사용자 메시지로 변환하고 시각은 원본 문자열을 유지하는가?", () => {
        expect(toMessageFromHistory(history)).toEqual({
            id: "c1",
            text: "질문입니다",
            sender: "user",
            timestamp: "2026-01-01T00:00:00",
        });
    });

    it("histories DTO 의 user 가 아닌 역할은 봇 메시지로 변환하는가?", () => {
        const result = toMessageFromHistory({ ...history, role: "assistant" });
        expect(result.sender).toBe("bot");
    });

    it("chatId 가 없으면 id 를, 둘 다 없으면 recordedAt-role 을 메시지 ID 로 사용하는가?", () => {
        expect(
            toMessageFromHistory({ ...history, chatId: "", id: "x" }).id,
        ).toBe("x");
        expect(toMessageFromHistory({ ...history, chatId: "" }).id).toBe(
            "2026-01-01T00:00:00-user",
        );
    });

    it("ask 응답은 봇 메시지로 변환하고 recordedAt 원본 문자열을 timestamp 로 두는가?", () => {
        const result = toMessageFromAsk({
            chatId: "",
            companyId: 10,
            employeeId: 1,
            sessionId: "s1",
            message: "답변",
            recordedAt: "2026-01-01T00:00:00Z",
            role: "assistant",
        });

        expect(result).toEqual({
            id: "2026-01-01T00:00:00Z-assistant",
            text: "답변",
            sender: "bot",
            timestamp: "2026-01-01T00:00:00Z",
        });
    });

    it("ask 응답의 user 역할은 사용자 메시지로 변환하는가?", () => {
        const result = toMessageFromAsk({
            chatId: "c2",
            companyId: 10,
            employeeId: 1,
            sessionId: "s1",
            message: "질문",
            recordedAt: "2026-01-01T00:00:00Z",
            role: "user",
        });
        expect(result.sender).toBe("user");
        expect(result.id).toBe("c2");
    });
});

describe("toUploadedFile", () => {
    const base: FileMetadataDto = {
        fileId: "f1",
        originName: "a.pdf",
        fileType: "pdf",
        uploadedAt: "2026-01-01T00:00:00",
    };

    it("클라이언트가 크기를 알면 MB 문자열을, 모르면 확장자를 대문자로 표시하는가?", () => {
        expect(toUploadedFile(base, 1024 * 1024).size).toBe("1.0MB");
        expect(toUploadedFile(base).size).toBe("PDF");
    });

    it("파일 형식 정보도 없으면 크기는 빈 문자열인가?", () => {
        expect(toUploadedFile({ ...base, fileType: "" }).size).toBe("");
    });

    it("employeeId 가 숫자이면 그대로 사용하는가?", () => {
        const result = toUploadedFile({
            ...base,
            employeeId: 20260041,
            companyId: 10,
        });

        expect(result.employeeId).toBe(20260041);
        expect(result.companyId).toBe(10);
        expect(result.id).toBe("f1");
        expect(result.name).toBe("a.pdf");
    });

    it("employeeId 가 객체로 중첩되어 있으면 사원번호와 회사번호를 꺼내는가?", () => {
        const result = toUploadedFile({
            ...base,
            employeeId: { employeeId: 20260101, companyId: { companyId: 10 } },
        });

        expect(result.employeeId).toBe(20260101);
        expect(result.companyId).toBe(10);
    });

    it("uploadedAt 이 잘못되면 undefined 로 두는가?", () => {
        expect(
            toUploadedFile({ ...base, uploadedAt: "잘못된 값" }).uploadedAt,
        ).toBeUndefined();
    });
});
