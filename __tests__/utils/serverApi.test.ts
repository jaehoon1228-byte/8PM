import { beforeEach, describe, expect, it, vi } from "vitest";
import { cookies } from "next/headers";
import {
    getAdminInitialData,
    getChatRoomHistories,
    getDashboardInitialData,
    isValidUuid,
} from "@/utils/serverApi";
import { ENDPOINTS } from "@/utils/endpoints";
import { emptyResponse, jsonResponse } from "@/__tests__/helpers/http";
import {
    requestAt,
    sentRequestsOf,
    stubFetchRoutes,
} from "@/__tests__/utils/_helpers/fetchRoutes";

vi.mock("next/headers", () => ({
    cookies: vi.fn(),
}));

const REFRESH_KEY = `POST ${ENDPOINTS.refresh}`;
const ME_KEY = `GET ${ENDPOINTS.me}`;
const SESSIONS_KEY = `GET ${ENDPOINTS.chatSessions}`;
const FILES_KEY = `GET ${ENDPOINTS.files}`;
const USERS_KEY = `GET ${ENDPOINTS.users}`;
const ALL_FILES_KEY = `GET ${ENDPOINTS.files}?allCompany=true`;
const VALID_UUID = "123e4567-e89b-12d3-a456-426614174000";

/**
 * `cookies()` 가 반환할 쿠키 저장소 mock 을 설정합니다.
 * @param values 쿠키 이름과 값
 */
function setCookies(values: Record<string, string>): void {
    vi.mocked(cookies).mockResolvedValue({
        get: (name: string) =>
            values[name] !== undefined
                ? { name, value: values[name] }
                : undefined,
    } as unknown as Awaited<ReturnType<typeof cookies>>);
}

/**
 * 재발급 성공 응답(Access Token 헤더 포함)을 만듭니다.
 * @returns 재발급 응답
 */
function refreshOk(): Response {
    return emptyResponse(200, {
        headers: { Authorization: "Bearer server-token" },
    });
}

/**
 * 파일 메타데이터 DTO 를 만듭니다.
 * @param fileId 파일 ID
 * @param extra 추가 필드
 * @returns FileMetadataDto 형태 객체
 */
function fileDto(fileId: string, extra: Record<string, unknown> = {}) {
    return {
        fileId,
        originName: `${fileId}.pdf`,
        fileType: "pdf",
        uploadedAt: "2026-01-01T00:00:00",
        ...extra,
    };
}

/**
 * 사원 정보 응답을 만듭니다.
 * @param role 권한 코드
 * @param companyId 회사 ID
 * @param employeeId 사원번호
 * @returns UserInfo 응답 객체
 */
function meBody(role: string, companyId = 10, employeeId = 20260101) {
    return {
        companyId,
        employeeId,
        username: "테스트",
        email: "t@example.com",
        role,
        createdAt: "2026-07-12T10:30:00",
    };
}

describe("serverApi (SSR 데이터 조회)", () => {
    beforeEach(() => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        vi.spyOn(console, "error").mockImplementation(() => {});
    });

    describe("isValidUuid", () => {
        it("표준 UUID 형식이면 true 를 반환하는가?", () => {
            expect(isValidUuid(VALID_UUID)).toBe(true);
            expect(isValidUuid(VALID_UUID.toUpperCase())).toBe(true);
        });

        it("UUID 형식이 아니면 false 를 반환하는가?", () => {
            expect(isValidUuid("abc")).toBe(false);
            expect(isValidUuid("123e4567-e89b-12d3-a456-42661417400")).toBe(
                false,
            );
            expect(isValidUuid("")).toBe(false);
        });
    });

    describe("getDashboardInitialData", () => {
        it("refreshToken 쿠키가 없으면 세션 만료로 판단하고 요청하지 않는가?", async () => {
            setCookies({});
            const fetchMock = stubFetchRoutes({});

            const result = await getDashboardInitialData();

            expect(result).toEqual({ status: "expired" });
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it("재발급이 실패하면 세션 만료로 판단하고 경고를 남기는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({ [REFRESH_KEY]: () => emptyResponse(401) });

            const result = await getDashboardInitialData();

            expect(result).toEqual({ status: "expired" });
            expect(console.warn).toHaveBeenCalled();
        });

        it("재발급 요청 자체가 실패하면 세션 만료로 판단하고 에러를 기록하는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({});

            const result = await getDashboardInitialData();

            expect(result).toEqual({ status: "expired" });
            expect(console.error).toHaveBeenCalled();
        });

        it("재발급 시 refreshToken 쿠키를 그대로 백엔드에 전달하는가?", async () => {
            setCookies({ refreshToken: "rt-value" });
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [ME_KEY]: () => jsonResponse(meBody("ROLE_USER")),
                [SESSIONS_KEY]: () => jsonResponse([]),
                [FILES_KEY]: () => jsonResponse([]),
            });

            await getDashboardInitialData();

            expect(requestAt(fetchMock, 0).headers.get("cookie")).toBe(
                "refreshToken=rt-value",
            );
        });

        it("초기 데이터를 병렬 조회해 사용자, 대화방, 본인 개인 파일만 담아 반환하는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [ME_KEY]: () => jsonResponse(meBody("ROLE_USER", 10, 20260101)),
                [SESSIONS_KEY]: () =>
                    jsonResponse([
                        {
                            sessionId: "s1",
                            companyId: 10,
                            employeeId: 20260101,
                            sessionTitle: "방",
                            createdAt: "2026-01-01T00:00:00",
                        },
                    ]),
                [FILES_KEY]: () =>
                    jsonResponse([
                        fileDto("mine", {
                            employeeId: 20260101,
                            shared: false,
                        }),
                        fileDto("other", {
                            employeeId: 20260102,
                            shared: false,
                        }),
                        fileDto("shared", {
                            employeeId: 20260101,
                            shared: true,
                        }),
                    ]),
            });

            const result = await getDashboardInitialData();

            expect(result.status).toBe("ok");
            if (result.status !== "ok") return;
            expect(result.data.userInfo?.username).toBe("테스트");
            expect(result.data.chatSessions).toEqual([
                { id: "s1", title: "방", messages: [], isLoaded: false },
            ]);
            expect(result.data.files?.map((f) => f.id)).toEqual(["mine"]);
        });

        it("대화방 목록이 404 이면 빈 배열로 대체하고 오류로 기록하지 않는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [ME_KEY]: () => jsonResponse(meBody("ROLE_USER")),
                [SESSIONS_KEY]: () => emptyResponse(404),
                [FILES_KEY]: () => jsonResponse([]),
            });

            const result = await getDashboardInitialData();

            expect(result.status).toBe("ok");
            if (result.status !== "ok") return;
            expect(result.data.chatSessions).toEqual([]);
            expect(console.error).not.toHaveBeenCalled();
        });

        it("사용자 정보 조회가 실패해도 페이지 전체는 ok 로 두고 사용자 정보만 null 로 두는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [ME_KEY]: () => emptyResponse(500),
                [SESSIONS_KEY]: () => jsonResponse([]),
                [FILES_KEY]: () => jsonResponse([]),
            });

            const result = await getDashboardInitialData();

            expect(result.status).toBe("ok");
            if (result.status !== "ok") return;
            expect(result.data.userInfo).toBeNull();
            expect(console.error).toHaveBeenCalled();
        });
    });

    describe("getChatRoomHistories", () => {
        it("UUID 형식이 아니면 요청 없이 not-found 를 반환하는가?", async () => {
            const fetchMock = stubFetchRoutes({});

            expect(await getChatRoomHistories("not-uuid")).toEqual({
                status: "not-found",
            });
            expect(fetchMock).not.toHaveBeenCalled();
        });

        it("refreshToken 쿠키가 없으면 expired 를 반환하는가?", async () => {
            setCookies({});
            stubFetchRoutes({});

            expect(await getChatRoomHistories(VALID_UUID)).toEqual({
                status: "expired",
            });
        });

        it("대화 내역을 조회해 메시지로 변환하는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [`GET ${ENDPOINTS.chatHistories(VALID_UUID)}`]: () =>
                    jsonResponse([
                        {
                            chatId: "c1",
                            message: "질문",
                            recordedAt: "2026-01-01T00:00:00",
                            role: "user",
                        },
                    ]),
            });

            const result = await getChatRoomHistories(VALID_UUID);

            expect(result).toEqual({
                status: "ok",
                messages: [
                    {
                        id: "c1",
                        text: "질문",
                        sender: "user",
                        timestamp: "2026-01-01T00:00:00",
                    },
                ],
            });
        });

        it("내역 조회에서 401 이면 expired 를 반환하는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [`GET ${ENDPOINTS.chatHistories(VALID_UUID)}`]: () =>
                    emptyResponse(401),
            });

            expect(await getChatRoomHistories(VALID_UUID)).toEqual({
                status: "expired",
            });
        });

        it.each([400, 403, 404])(
            "내역 조회가 %i 이면 not-found 를 반환하는가?",
            async (status) => {
                setCookies({ refreshToken: "rt" });
                stubFetchRoutes({
                    [REFRESH_KEY]: refreshOk,
                    [`GET ${ENDPOINTS.chatHistories(VALID_UUID)}`]: () =>
                        emptyResponse(status),
                });

                expect(await getChatRoomHistories(VALID_UUID)).toEqual({
                    status: "not-found",
                });
            },
        );

        it("그 밖의 서버 오류는 기록한 뒤 에러를 다시 던지는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [`GET ${ENDPOINTS.chatHistories(VALID_UUID)}`]: () =>
                    emptyResponse(500),
            });

            await expect(getChatRoomHistories(VALID_UUID)).rejects.toThrow();
            expect(console.error).toHaveBeenCalled();
        });
    });

    describe("getAdminInitialData", () => {
        it("refreshToken 쿠키가 없으면 expired 를 반환하는가?", async () => {
            setCookies({});
            stubFetchRoutes({});

            expect(await getAdminInitialData()).toEqual({ status: "expired" });
        });

        it("일반 사원이면 관리자 전용 API 를 호출하지 않고 관리자 데이터를 null 로 두는가?", async () => {
            setCookies({ refreshToken: "rt" });
            const fetchMock = stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [ME_KEY]: () => jsonResponse(meBody("ROLE_USER")),
            });

            const result = await getAdminInitialData();

            expect(result.status).toBe("ok");
            if (result.status !== "ok") return;
            expect(result.data.companyUsers).toBeNull();
            expect(result.data.sharedFiles).toBeNull();
            expect(result.data.userFilesMap).toBeNull();
            // 정확한 경로(/api/v1/users)만 검사 (/api/v1/users/me 와 구분)
            const calledUsers = sentRequestsOf(fetchMock).some(
                (request) => new URL(request.url).pathname === ENDPOINTS.users,
            );
            expect(calledUsers).toBe(false);
        });

        it("중간관리자는 같은 회사의 일반 사원만 보고 공용 파일과 사원별 파일을 묶는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [ME_KEY]: () =>
                    jsonResponse(meBody("ROLE_MANAGER", 10, 20260041)),
                [USERS_KEY]: () =>
                    jsonResponse([
                        { ...meBody("ROLE_MASTER", 10, 20260000) },
                        { ...meBody("ROLE_MANAGER", 10, 20260041) },
                        { ...meBody("ROLE_USER", 10, 20260101) },
                        { ...meBody("ROLE_USER", 20, 20260202) },
                    ]),
                [ALL_FILES_KEY]: () =>
                    jsonResponse([
                        fileDto("shared1", { shared: true, companyId: 10 }),
                        fileDto("user1", {
                            shared: false,
                            employeeId: 20260101,
                        }),
                    ]),
            });

            const result = await getAdminInitialData();

            expect(result.status).toBe("ok");
            if (result.status !== "ok") return;
            expect(result.data.companyUsers?.map((u) => u.employeeId)).toEqual([
                20260041, 20260101,
            ]);
            expect(result.data.sharedFiles?.map((f) => f.id)).toEqual([
                "shared1",
            ]);
            expect(result.data.sharedFiles?.[0].shared).toBe(true);
            expect(
                result.data.userFilesMap?.[20260101].map((f) => f.id),
            ).toEqual(["user1"]);
            expect(result.data.userFilesMap?.[20260041]).toEqual([]);
        });

        it("최고관리자는 전체 사원 목록을 보는가?", async () => {
            setCookies({ refreshToken: "rt" });
            stubFetchRoutes({
                [REFRESH_KEY]: refreshOk,
                [ME_KEY]: () =>
                    jsonResponse(meBody("ROLE_MASTER", 10, 20260000)),
                [USERS_KEY]: () =>
                    jsonResponse([
                        meBody("ROLE_MASTER", 10, 20260000),
                        meBody("ROLE_USER", 20, 20260202),
                    ]),
                [ALL_FILES_KEY]: () => jsonResponse([]),
            });

            const result = await getAdminInitialData();

            expect(result.status).toBe("ok");
            if (result.status !== "ok") return;
            expect(result.data.companyUsers?.map((u) => u.employeeId)).toEqual([
                20260000, 20260202,
            ]);
        });
    });
});
