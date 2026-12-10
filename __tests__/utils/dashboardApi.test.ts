import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearRefreshToken } from "@/utils/createHttpOnlyCookie";
import {
    askToLlm,
    createAdminUser,
    createChatSession,
    deleteAdminUser,
    deleteChatSession,
    deleteFile,
    extractErrorMessage,
    fetchAdminUsers,
    fetchAllCompanyFilesByEmployeeMap,
    fetchChatHistories,
    fetchChatSessions,
    fetchCompanySharedFiles,
    fetchMyInfo,
    fetchPersonalFiles,
    fetchUserPersonalFilesForAdmin,
    getStoredPersonalFiles,
    getStoredSharedFiles,
    isSessionExpired,
    logout,
    removeStoredPersonalFiles,
    setStoredPersonalFiles,
    setStoredSharedFiles,
    uploadFiles,
    uploadSingleFile,
} from "@/utils/dashboardApi";
import { clearCachedAccessToken, setCachedAccessToken } from "@/utils/api";
import { ENDPOINTS } from "@/utils/endpoints";
import {
    setStoredChatSessions,
    getStoredChatSessions,
} from "@/utils/store/chatSessionStore";
import { ThemeMode, usePreferenceStore } from "@/utils/store/preferenceStore";
import { resetStores } from "@/utils/store/resetStores";
import {
    emptyResponse,
    jsonResponse,
    textResponse,
    createHttpError,
} from "@/__tests__/helpers/http";
import {
    requestAt,
    routeKeyOf,
    stubFetchRoutes,
} from "@/__tests__/utils/_helpers/fetchRoutes";
import type { UploadedFile } from "@/types/dashboard";

vi.mock("@/utils/createHttpOnlyCookie", () => ({
    clearRefreshToken: vi.fn(async () => {}),
    setRefreshToken: vi.fn(async () => {}),
}));

const REFRESH_KEY = `POST ${ENDPOINTS.refresh}`;

/**
 * 테스트용 업로드 파일 메타데이터를 만듭니다.
 * @param id 파일 ID
 * @param extra 추가 필드
 * @returns 업로드 파일 객체
 */
function uploaded(id: string, extra: Partial<UploadedFile> = {}): UploadedFile {
    return { id, name: `${id}.pdf`, size: "1.0MB", ...extra };
}

/**
 * 서버 응답 형태의 파일 메타데이터 DTO 를 만듭니다.
 * @param fileId 파일 ID
 * @param extra 추가 필드
 * @returns FileMetadataDto 형태의 객체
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

describe("dashboardApi", () => {
    beforeEach(() => {
        // 메모리 상태(zustand)가 테스트 사이에 새지 않도록 스토어 초기화
        resetStores();
        clearCachedAccessToken();
        // 토큰이 캐시되어 있으면 API 호출마다 재발급 요청이 생기지 않음
        setCachedAccessToken("test-token");
    });

    describe("isSessionExpired", () => {
        it("401 HTTP 에러이면 true 를 반환하는가?", () => {
            expect(isSessionExpired(createHttpError(401))).toBe(true);
        });

        it("다른 상태 코드나 일반 에러이면 false 를 반환하는가?", () => {
            expect(isSessionExpired(createHttpError(403))).toBe(false);
            expect(isSessionExpired(new Error("401"))).toBe(false);
            expect(isSessionExpired(null)).toBe(false);
        });
    });

    describe("extractErrorMessage", () => {
        it("문자열 본문이면 그대로 메시지로 사용하는가?", async () => {
            const error = createHttpError(400, "파일이 너무 큽니다.");

            expect(await extractErrorMessage(error, "기본")).toBe(
                "파일이 너무 큽니다.",
            );
        });

        it("객체 본문의 message 필드를 우선 사용하는가?", async () => {
            const error = createHttpError(400, {
                message: "메시지",
                error: "에러",
            });

            expect(await extractErrorMessage(error, "기본")).toBe("메시지");
        });

        it("message 가 없거나 비어 있으면 error 필드를 사용하는가?", async () => {
            expect(
                await extractErrorMessage(
                    createHttpError(400, { error: "에러" }),
                    "기본",
                ),
            ).toBe("에러");
            expect(
                await extractErrorMessage(
                    createHttpError(400, { message: "  ", error: "에러" }),
                    "기본",
                ),
            ).toBe("에러");
        });

        it("파일 업로드 오류 배열이면 첫 번째 원소의 message 를 사용하는가?", async () => {
            const error = createHttpError(400, [
                {
                    message: "지원하지 않는 형식입니다.",
                    fileData: null,
                    parsedData: null,
                },
                { message: "두 번째", fileData: null, parsedData: null },
            ]);

            expect(await extractErrorMessage(error, "기본")).toBe(
                "지원하지 않는 형식입니다.",
            );
        });

        it("본문이 비었거나 메시지를 찾을 수 없으면 fallback 을 사용하는가?", async () => {
            expect(
                await extractErrorMessage(createHttpError(500), "기본"),
            ).toBe("기본");
            expect(
                await extractErrorMessage(createHttpError(500, ""), "기본"),
            ).toBe("기본");
            expect(
                await extractErrorMessage(createHttpError(500, "   "), "기본"),
            ).toBe("기본");
            expect(
                await extractErrorMessage(createHttpError(500, []), "기본"),
            ).toBe("기본");
            expect(
                await extractErrorMessage(
                    createHttpError(500, { message: "" }),
                    "기본",
                ),
            ).toBe("기본");
            expect(
                await extractErrorMessage(createHttpError(500, 123), "기본"),
            ).toBe("기본");
        });

        it("HTTP 에러가 아닌 Error 는 그 메시지를 사용하는가?", async () => {
            expect(
                await extractErrorMessage(new Error("네트워크 끊김"), "기본"),
            ).toBe("네트워크 끊김");
        });

        it("메시지가 빈 Error 나 Error 가 아닌 값이면 fallback 을 사용하는가?", async () => {
            expect(await extractErrorMessage(new Error(""), "기본")).toBe(
                "기본",
            );
            expect(await extractErrorMessage("문자열", "기본")).toBe("기본");
        });
    });

    describe("사용자 정보", () => {
        it("내 정보를 조회하고 생성일을 ZonedDateTime 으로 변환하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.me}`]: () =>
                    jsonResponse({
                        companyId: 10,
                        employeeId: 20260041,
                        username: "홍길동",
                        email: "a@b.com",
                        role: "ROLE_MANAGER",
                        createdAt: "2026-06-09T09:00:00",
                    }),
            });

            const info = await fetchMyInfo();

            expect(info.username).toBe("홍길동");
            expect(info.createdAt?.toPlainDateTime().toString()).toBe(
                "2026-06-09T09:00:00",
            );
        });

        it("관리자 사용자 목록을 조회하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.users}`]: () =>
                    jsonResponse([
                        {
                            companyId: 10,
                            employeeId: 1,
                            username: "a",
                            email: "a@b.com",
                            role: "ROLE_USER",
                        },
                    ]),
            });

            const users = await fetchAdminUsers();

            expect(users.map((u) => u.employeeId)).toEqual([1]);
        });

        it("계정 생성은 응답 본문 텍스트를 반환하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [`POST ${ENDPOINTS.users}`]: () => textResponse("생성 완료"),
            });

            const message = await createAdminUser({
                companyId: 10,
                employeeId: 1,
                password: "Password1!",
                username: "a",
                email: "a@b.com",
                role: "ROLE_USER",
            });

            expect(message).toBe("생성 완료");
            expect(requestAt(fetchMock, 0).method).toBe("POST");
        });
    });

    describe("대화방", () => {
        it("대화방 목록을 조회해 ChatSession 으로 변환하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.chatSessions}`]: () =>
                    jsonResponse([
                        {
                            sessionId: "s1",
                            companyId: 10,
                            employeeId: 1,
                            sessionTitle: "첫 대화",
                            createdAt: "2026-01-01T00:00:00",
                        },
                    ]),
            });

            const sessions = await fetchChatSessions();

            expect(sessions).toEqual([
                { id: "s1", title: "첫 대화", messages: [], isLoaded: false },
            ]);
        });

        it("목록 API 가 404 이면 에러 대신 빈 배열을 반환하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.chatSessions}`]: () => emptyResponse(404),
            });

            expect(await fetchChatSessions()).toEqual([]);
        });

        it("목록 API 가 405 이면 에러 대신 빈 배열을 반환하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.chatSessions}`]: () => emptyResponse(405),
            });

            expect(await fetchChatSessions()).toEqual([]);
        });

        it("목록 API 가 그 밖의 오류이면 에러를 던지는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.chatSessions}`]: () => emptyResponse(403),
            });

            await expect(fetchChatSessions()).rejects.toThrow();
        });

        it("새 대화방을 생성하면 제목을 본문으로 보내고 로드 완료 상태로 반환하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [`POST ${ENDPOINTS.createSession}`]: () =>
                    jsonResponse({
                        sessionId: "s9",
                        companyId: 10,
                        employeeId: 1,
                        sessionTitle: "새 대화",
                        createdAt: "2026-01-01T00:00:00",
                    }),
            });

            const session = await createChatSession("새 대화");

            expect(session).toEqual({
                id: "s9",
                title: "새 대화",
                messages: [],
                isLoaded: true,
            });
            expect(await requestAt(fetchMock, 0).json()).toEqual({
                title: "새 대화",
            });
        });

        it("임시 대화방(temp-)은 서버 요청 없이 삭제를 끝내는가?", async () => {
            const fetchMock = stubFetchRoutes({});

            await deleteChatSession("temp-123");

            expect(fetchMock).not.toHaveBeenCalled();
        });

        it("대화방을 삭제하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [`DELETE ${ENDPOINTS.deleteSession("abc")}`]: () =>
                    emptyResponse(204),
            });

            await deleteChatSession("abc");

            expect(fetchMock).toHaveBeenCalledTimes(1);
        });

        it("백엔드 미구현 응답(404, 405)이면 오류 없이 삭제를 끝내는가?", async () => {
            stubFetchRoutes({
                [`DELETE ${ENDPOINTS.deleteSession("a404")}`]: () =>
                    emptyResponse(404),
                [`DELETE ${ENDPOINTS.deleteSession("a405")}`]: () =>
                    emptyResponse(405),
            });

            await expect(deleteChatSession("a404")).resolves.toBeUndefined();
            await expect(deleteChatSession("a405")).resolves.toBeUndefined();
        });

        it("그 밖의 실패(403 등)는 에러를 던지는가?", async () => {
            stubFetchRoutes({
                [`DELETE ${ENDPOINTS.deleteSession("a403")}`]: () =>
                    emptyResponse(403),
            });

            await expect(deleteChatSession("a403")).rejects.toThrow();
        });

        it("과거 대화 내역을 조회해 메시지로 변환하며 시각은 원본 문자열을 유지하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.chatHistories("s1")}`]: () =>
                    jsonResponse([
                        {
                            chatId: "c1",
                            message: "질문",
                            recordedAt: "2026-01-01T00:00:00",
                            role: "user",
                        },
                    ]),
            });

            const messages = await fetchChatHistories("s1");

            expect(messages).toEqual([
                {
                    id: "c1",
                    text: "질문",
                    sender: "user",
                    timestamp: "2026-01-01T00:00:00",
                },
            ]);
        });

        it("질문을 보내면 message 본문으로 전송하고 답변을 메시지로 반환하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [`POST ${ENDPOINTS.askToLlm("s1")}`]: () =>
                    jsonResponse({
                        chatId: "",
                        companyId: 10,
                        employeeId: 1,
                        sessionId: "s1",
                        message: "답변",
                        recordedAt: "2026-01-01T00:00:00Z",
                        role: "assistant",
                    }),
            });

            const answer = await askToLlm("s1", "질문");

            expect(await requestAt(fetchMock, 0).json()).toEqual({
                message: "질문",
            });
            expect(answer.sender).toBe("bot");
            expect(answer.text).toBe("답변");
            expect(answer.timestamp).toBe("2026-01-01T00:00:00Z");
        });
    });

    describe("로컬 파일 메타데이터 저장", () => {
        it("회사 공용 파일과 사원 개별 파일을 저장하고 조회하는가?", () => {
            setStoredSharedFiles(10, [uploaded("s1", { shared: true })]);
            setStoredPersonalFiles(1, [uploaded("p1")]);

            expect(getStoredSharedFiles(10).map((f) => f.id)).toEqual(["s1"]);
            expect(getStoredPersonalFiles(1).map((f) => f.id)).toEqual(["p1"]);
            expect(getStoredSharedFiles(99)).toEqual([]);
            expect(getStoredPersonalFiles(99)).toEqual([]);
        });

        it("removeStoredPersonalFiles 는 사원의 개별 파일을 지우는가?", () => {
            setStoredPersonalFiles(1, [uploaded("p1")]);

            removeStoredPersonalFiles(1);

            expect(getStoredPersonalFiles(1)).toEqual([]);
        });
    });

    describe("개인 파일", () => {
        it("내 파일 목록에서 공용 파일과 다른 사원의 파일을 제외하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.files}`]: () =>
                    jsonResponse([
                        fileDto("mine", { employeeId: 1, shared: false }),
                        fileDto("other", { employeeId: 2, shared: false }),
                        fileDto("shared", { employeeId: 1, shared: true }),
                        fileDto("noemp", { shared: false }),
                    ]),
            });

            const files = await fetchPersonalFiles(1);

            expect(files.map((f) => f.id)).toEqual(["mine", "noemp"]);
        });

        it("업로드 응답이 객체이면 파일 메타데이터를 반환하고 공용/대상 정보를 반영하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                "POST /api/v1/files?shared=true&targetEmployeeId=20260101&targetCompanyId=10":
                    () =>
                        jsonResponse({
                            message: "",
                            fileData: fileDto("f1"),
                            parsedData: [],
                        }),
            });
            const file = new File(["data"], "f1.pdf", {
                type: "application/pdf",
            });

            const result = await uploadSingleFile(file, true, 20260101, 10);

            expect(result.id).toBe("f1");
            expect(result.shared).toBe(true);
            expect(result.employeeId).toBe(20260101);
            expect(result.companyId).toBe(10);
            expect(fetchMock).toHaveBeenCalledTimes(1);
        });

        it("업로드 응답이 배열이면 첫 번째 원소를 사용하는가?", async () => {
            stubFetchRoutes({
                "POST /api/v1/files?shared=false": () =>
                    jsonResponse([
                        {
                            message: "",
                            fileData: fileDto("arr"),
                            parsedData: [],
                        },
                    ]),
            });

            const result = await uploadSingleFile(new File(["x"], "arr.pdf"));

            expect(result.id).toBe("arr");
            expect(result.shared).toBe(false);
        });

        it("업로드 응답에 fileData 가 없으면 서버 메시지로 에러를 던지는가?", async () => {
            stubFetchRoutes({
                "POST /api/v1/files?shared=false": () =>
                    jsonResponse({
                        message: "서버 지연",
                        fileData: null,
                        parsedData: null,
                    }),
            });

            await expect(
                uploadSingleFile(new File(["x"], "x.pdf")),
            ).rejects.toThrow("서버 지연");
        });

        it("업로드 응답 메시지도 없으면 기본 안내 메시지로 에러를 던지는가?", async () => {
            stubFetchRoutes({
                "POST /api/v1/files?shared=false": () =>
                    jsonResponse({
                        message: "",
                        fileData: null,
                        parsedData: null,
                    }),
            });

            await expect(
                uploadSingleFile(new File(["x"], "x.pdf")),
            ).rejects.toThrow("파일 업로드가 지연되고 있습니다.");
        });

        it("여러 파일을 업로드할 때 일부가 실패해도 나머지는 계속 올리고 실패 사유를 모으는가?", async () => {
            let calls = 0;
            stubFetchRoutes({
                "POST /api/v1/files?shared=false": () => {
                    calls++;
                    return calls === 1
                        ? jsonResponse({
                              message: "",
                              fileData: fileDto("ok1"),
                              parsedData: [],
                          })
                        : jsonResponse(
                              { error: "지원하지 않는 형식" },
                              { status: 400 },
                          );
                },
            });

            const result = await uploadFiles([
                new File(["a"], "a.pdf"),
                new File(["b"], "b.pdf"),
            ]);

            expect(result.uploaded.map((f) => f.id)).toEqual(["ok1"]);
            expect(result.failed).toHaveLength(1);
            expect(result.failed[0].reason).toBe("지원하지 않는 형식");
        });

        it("업로드 중 세션이 만료되면 에러를 그대로 던지는가?", async () => {
            stubFetchRoutes({
                [REFRESH_KEY]: () => emptyResponse(401),
                "POST /api/v1/files?shared=false": () => emptyResponse(401),
            });

            const error = await uploadFiles([new File(["a"], "a.pdf")]).catch(
                (e: unknown) => e,
            );

            expect(isSessionExpired(error)).toBe(true);
        });

        it("파일을 삭제하고 삭제 응답을 반환하는가?", async () => {
            stubFetchRoutes({
                [`DELETE ${ENDPOINTS.deleteFile("f1")}`]: () =>
                    jsonResponse({
                        fileId: "f1",
                        message: "삭제됨",
                        deletedAt: null,
                    }),
            });

            const result = await deleteFile("f1");

            expect(result.message).toBe("삭제됨");
        });
    });

    describe("관리자 기능", () => {
        it("사용자를 삭제하면 companyId 쿼리 없이 요청하고 로컬 데이터도 지우는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [`DELETE ${ENDPOINTS.deleteUser(20260101)}`]: () =>
                    textResponse("삭제 완료"),
            });
            setStoredPersonalFiles(20260101, [uploaded("p1")]);
            setStoredChatSessions(20260101, [
                { id: "room", title: "방", messages: [], isLoaded: false },
            ]);

            const message = await deleteAdminUser(20260101);

            expect(message).toBe("삭제 완료");
            expect(routeKeyOf(fetchMock.mock.calls[0][0])).toBe(
                `DELETE ${ENDPOINTS.deleteUser(20260101)}`,
            );
            expect(getStoredPersonalFiles(20260101)).toEqual([]);
            expect(getStoredChatSessions(20260101)).toEqual([]);
        });

        it("최고관리자가 다른 회사 사원을 지울 때는 companyId 쿼리를 함께 보내는가?", async () => {
            stubFetchRoutes({
                [`DELETE ${ENDPOINTS.deleteUser(20260201)}?companyId=20`]: () =>
                    textResponse("삭제 완료"),
            });

            await expect(deleteAdminUser(20260201, 20)).resolves.toBe(
                "삭제 완료",
            );
        });

        it("회사 공용 파일 목록은 회사 기준으로 걸러 내고 로컬에 저장하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.files}?shared=true&companyId=10`]: () =>
                    jsonResponse([
                        fileDto("s1", { shared: true, companyId: 10 }),
                        fileDto("s2", { shared: true, companyId: 20 }),
                        fileDto("u1", { shared: false, companyId: 10 }),
                    ]),
            });

            const files = await fetchCompanySharedFiles(10);

            expect(files.map((f) => f.id)).toEqual(["s1"]);
            expect(files[0].shared).toBe(true);
            expect(files[0].companyId).toBe(10);
            expect(getStoredSharedFiles(10).map((f) => f.id)).toEqual(["s1"]);
        });

        it("회사 공용 파일 조회가 세션 만료가 아닌 실패이면 로컬 목록을 반환하는가?", async () => {
            setStoredSharedFiles(10, [
                uploaded("cached", { shared: true, companyId: 10 }),
            ]);
            stubFetchRoutes({
                [`GET ${ENDPOINTS.files}?shared=true&companyId=10`]: () =>
                    emptyResponse(403),
            });

            const files = await fetchCompanySharedFiles(10);

            expect(files.map((f) => f.id)).toEqual(["cached"]);
        });

        it("회사 공용 파일 조회에서 세션이 만료되면 에러를 그대로 던지는가?", async () => {
            stubFetchRoutes({
                [REFRESH_KEY]: () => emptyResponse(401),
                [`GET ${ENDPOINTS.files}?shared=true&companyId=10`]: () =>
                    emptyResponse(401),
            });

            const error = await fetchCompanySharedFiles(10).catch(
                (e: unknown) => e,
            );

            expect(isSessionExpired(error)).toBe(true);
        });

        it("특정 사원의 개별 파일은 공용 파일과 다른 사원 파일을 제외하는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.files}?employeeId=20260101&companyId=10`]:
                    () =>
                        jsonResponse([
                            fileDto("p1", {
                                employeeId: 20260101,
                                companyId: 10,
                                shared: false,
                            }),
                            fileDto("p2", {
                                employeeId: 20260102,
                                companyId: 10,
                                shared: false,
                            }),
                            fileDto("s1", {
                                employeeId: 20260101,
                                companyId: 10,
                                shared: true,
                            }),
                        ]),
            });

            const files = await fetchUserPersonalFilesForAdmin(20260101, 10);

            expect(files.map((f) => f.id)).toEqual(["p1"]);
            expect(getStoredPersonalFiles(20260101).map((f) => f.id)).toEqual([
                "p1",
            ]);
        });

        it("사원 개별 파일 조회가 실패하면 로컬 목록을 반환하는가?", async () => {
            setStoredPersonalFiles(20260101, [
                uploaded("cachedP", { employeeId: 20260101 }),
            ]);
            stubFetchRoutes({
                [`GET ${ENDPOINTS.files}?employeeId=20260101&companyId=10`]:
                    () => emptyResponse(403),
            });

            const files = await fetchUserPersonalFilesForAdmin(20260101, 10);

            expect(files.map((f) => f.id)).toEqual(["cachedP"]);
        });

        it("사원 개별 파일 조회에서 세션이 만료되면 에러를 그대로 던지는가?", async () => {
            stubFetchRoutes({
                [REFRESH_KEY]: () => emptyResponse(401),
                [`GET ${ENDPOINTS.files}?employeeId=20260101&companyId=10`]:
                    () => emptyResponse(401),
            });

            const error = await fetchUserPersonalFilesForAdmin(
                20260101,
                10,
            ).catch((e: unknown) => e);

            expect(isSessionExpired(error)).toBe(true);
        });

        it("전 사원 파일을 한 번에 조회해 사원별로 묶는가?", async () => {
            stubFetchRoutes({
                [`GET ${ENDPOINTS.files}?allCompany=true&companyId=10`]: () =>
                    jsonResponse([
                        fileDto("a1", {
                            employeeId: 1,
                            companyId: 10,
                            shared: false,
                        }),
                        fileDto("a2", {
                            employeeId: 2,
                            companyId: 10,
                            shared: false,
                        }),
                        fileDto("shared", {
                            employeeId: 1,
                            companyId: 10,
                            shared: true,
                        }),
                        fileDto("unknown", {
                            employeeId: 99,
                            companyId: 10,
                            shared: false,
                        }),
                    ]),
            });

            const map = await fetchAllCompanyFilesByEmployeeMap(10, [1, 2]);

            expect(map[1].map((f) => f.id)).toEqual(["a1"]);
            expect(map[2].map((f) => f.id)).toEqual(["a2"]);
            expect(getStoredPersonalFiles(2).map((f) => f.id)).toEqual(["a2"]);
        });

        it("전 사원 파일 조회가 실패하면 로컬 목록으로 채운 맵을 반환하는가?", async () => {
            setStoredPersonalFiles(1, [uploaded("cachedA", { employeeId: 1 })]);
            stubFetchRoutes({
                [`GET ${ENDPOINTS.files}?allCompany=true&companyId=10`]: () =>
                    emptyResponse(403),
            });

            const map = await fetchAllCompanyFilesByEmployeeMap(10, [1, 2]);

            expect(map[1].map((f) => f.id)).toEqual(["cachedA"]);
            expect(map[2]).toEqual([]);
        });

        it("전 사원 파일 조회에서 세션이 만료되면 에러를 그대로 던지는가?", async () => {
            stubFetchRoutes({
                [REFRESH_KEY]: () => emptyResponse(401),
                [`GET ${ENDPOINTS.files}?allCompany=true&companyId=10`]: () =>
                    emptyResponse(401),
            });

            const error = await fetchAllCompanyFilesByEmployeeMap(
                10,
                [1],
            ).catch((e: unknown) => e);

            expect(isSessionExpired(error)).toBe(true);
        });
    });

    describe("logout", () => {
        it("본문 없이 쿠키 포함 요청으로 로그아웃 API 를 호출하고 재발급 요청은 보내지 않는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [`POST ${ENDPOINTS.logout}`]: () => emptyResponse(200),
            });

            await logout();

            expect(fetchMock).toHaveBeenCalledTimes(1);
            const request = requestAt(fetchMock, 0);
            expect(request.method).toBe("POST");
            expect(new URL(request.url).pathname).toBe(ENDPOINTS.logout);
            expect(request.body).toBeNull();
        });

        it("로그아웃 API 가 400 이나 401 을 응답해도 오류 없이 정리까지 끝내는가?", async () => {
            stubFetchRoutes({
                [`POST ${ENDPOINTS.logout}`]: () => emptyResponse(400),
            });
            usePreferenceStore.getState().setTheme(ThemeMode.Dark);

            await expect(logout()).resolves.toBeUndefined();

            expect(clearRefreshToken).toHaveBeenCalled();
            expect(usePreferenceStore.getState().theme).toBe(ThemeMode.Light);
        });

        it("요청 자체가 실패해도 쿠키와 스토어는 정리한 뒤 에러를 던지는가?", async () => {
            stubFetchRoutes({});
            usePreferenceStore.getState().setNotifications(true);

            await expect(logout()).rejects.toThrow();

            expect(clearRefreshToken).toHaveBeenCalled();
            expect(usePreferenceStore.getState().notifications).toBe(false);
        });

        it("로그아웃 후에는 캐시된 Access Token 이 사라져 다음 요청에서 재발급하는가?", async () => {
            const fetchMock = stubFetchRoutes({
                [`POST ${ENDPOINTS.logout}`]: () => emptyResponse(200),
                [REFRESH_KEY]: () => emptyResponse(401),
                [`GET ${ENDPOINTS.me}`]: () => jsonResponse({}),
            });

            await logout();
            await fetchMyInfo().catch(() => undefined);

            const refreshCalls = fetchMock.mock.calls.filter(
                ([input]) => routeKeyOf(input) === REFRESH_KEY,
            );
            expect(refreshCalls.length).toBeGreaterThanOrEqual(1);
        });
    });
});
