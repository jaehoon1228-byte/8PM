import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isHTTPError } from "ky";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { renderToString } from "react-dom/server";
import AdminDashboard from "@/components/admin/AdminDashboard";
import type {
    AdminInitialData,
    UploadedFile,
    UserInfo,
} from "@/types/dashboard";
import {
    createAdminUser,
    deleteAdminUser,
    deleteFile,
    extractErrorMessage,
    fetchAdminUsers,
    fetchAllCompanyFilesByEmployeeMap,
    fetchCompanySharedFiles,
    fetchUserPersonalFilesForAdmin,
    getStoredPersonalFiles,
    getStoredSharedFiles,
    isSessionExpired,
    setStoredSharedFiles,
    uploadFiles,
} from "@/utils/dashboardApi";
import { formatCreatedDate } from "@/utils/preferences";
import { parseDateTime } from "@/utils/time";
import { createHttpError } from "@/__tests__/helpers/http";
import {
    resetNavigationMocks,
    routerMock,
} from "@/__tests__/helpers/nextNavigation";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/utils/dashboardApi", () => ({
    createAdminUser: vi.fn(),
    deleteAdminUser: vi.fn(),
    deleteFile: vi.fn(),
    extractErrorMessage: vi.fn(),
    fetchAdminUsers: vi.fn(),
    fetchAllCompanyFilesByEmployeeMap: vi.fn(),
    fetchCompanySharedFiles: vi.fn(),
    fetchUserPersonalFilesForAdmin: vi.fn(),
    getStoredPersonalFiles: vi.fn(),
    getStoredSharedFiles: vi.fn(),
    isSessionExpired: vi.fn(),
    setStoredPersonalFiles: vi.fn(),
    setStoredSharedFiles: vi.fn(),
    uploadFiles: vi.fn(),
}));

/** 서버 응답(JSON) 형태의 사용자 픽스처. 날짜 필드(createdAt)를 두지 않아 문자열/Temporal 값 어느 쪽과도 호환됩니다. */
type UserFixture = Omit<UserInfo, "createdAt">;

/** 서버 응답(JSON) 형태의 파일 픽스처. 날짜 필드(uploadedAt)를 두지 않습니다. */
type UploadedFileFixture = Omit<UploadedFile, "uploadedAt">;

const MANAGER: UserFixture = {
    companyId: 10,
    companyName: "테스트 회사",
    employeeId: 20260041,
    username: "김관리",
    email: "manager@test.com",
    role: "ROLE_MANAGER",
};

const MASTER: UserFixture = {
    companyId: 10,
    companyName: "테스트 회사",
    employeeId: 20260000,
    username: "최고관리",
    email: "master@test.com",
    role: "ROLE_MASTER",
};

const USER_HONG: UserFixture = {
    companyId: 10,
    employeeId: 20260101,
    username: "홍길동",
    email: "hong@test.com",
    role: "ROLE_USER",
};

const USER_LEE: UserFixture = {
    companyId: 10,
    employeeId: 20260102,
    username: "이순신",
    email: "lee@test.com",
    role: "ROLE_USER",
};

const USER_PARK: UserFixture = {
    companyId: 20,
    companyName: "다른 회사",
    employeeId: 20260202,
    username: "박다른",
    email: "park@other.com",
    role: "ROLE_USER",
};

const ALL_USERS: UserFixture[] = [
    MANAGER,
    MASTER,
    USER_HONG,
    USER_LEE,
    USER_PARK,
];

const SHARED_FILES: UploadedFileFixture[] = [
    {
        id: "s1",
        name: "품질기준.pdf",
        size: "1.2MB",
        shared: true,
        companyId: 10,
    },
    {
        id: "s2",
        name: "설비목록.xlsx",
        size: "340KB",
        shared: true,
        companyId: 10,
    },
];

const OTHER_SHARED_FILES: UploadedFileFixture[] = [
    {
        id: "o1",
        name: "다른회사자료.pdf",
        size: "500KB",
        shared: true,
        companyId: 20,
    },
];

const PERSONAL_FILE: UploadedFileFixture = {
    id: "p1",
    name: "개인메모.docx",
    size: "12KB",
    employeeId: 20260101,
};

const PASSWORD_MESSAGE =
    "비밀번호는 8-256자리여야 하며, 영문, 숫자, 특수문자를 각각 1개 이상 포함해야 합니다.";

const VALID_ACCOUNT = {
    employeeId: "20260104",
    username: "신입사원",
    email: "new@test.com",
    password: "Password1!",
    confirmPassword: "Password1!",
};

const SHARED_INPUT = 0;
const USER_INPUT = 1;

/**
 * 나중에 resolve 할 수 있는 Promise 를 만듭니다. 진행 중 상태와 응답 순서를 테스트할 때 사용합니다.
 * @returns Promise 와 resolve/reject 함수
 */
function createDeferred<T>() {
    let resolve: (value: T) => void = () => {};
    let reject: (reason: unknown) => void = () => {};
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

/**
 * 마운트 시 시작된 비동기 조회(mock Promise 체인)가 모두 끝날 때까지 기다립니다.
 * 마운트 조회 결과가 뒤늦게 상태를 덮어쓰는 순서 문제를 피하기 위해 상호작용 전에 호출합니다.
 */
async function flushAsync() {
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

/**
 * 관리자 SSR 초기 데이터 픽스처를 만듭니다.
 * @param overrides 기본값을 덮어쓸 필드
 * @returns 초기 데이터
 */
function createInitialData(
    overrides: Partial<AdminInitialData> = {},
): AdminInitialData {
    return {
        userInfo: MANAGER,
        companyUsers: [MANAGER, USER_HONG, USER_LEE],
        sharedFiles: SHARED_FILES,
        userFilesMap: { 20260101: [PERSONAL_FILE] },
        ...overrides,
    };
}

interface RenderOptions {
    userInfo?: UserFixture;
    initialData?: AdminInitialData;
    /** true 이면 SSR 초기 데이터를 넘기지 않아 클라이언트에서 조회합니다. */
    noInitialData?: boolean;
}

/**
 * AdminDashboard 를 렌더링합니다.
 * @param options 사용자 정보, 초기 데이터 및 초기 데이터 생략 여부
 * @returns render 결과
 */
function renderAdmin({
    userInfo = MANAGER,
    initialData = createInitialData(),
    noInitialData = false,
}: RenderOptions = {}) {
    return render(
        <AdminDashboard
            userInfo={userInfo}
            initialData={noInitialData ? undefined : initialData}
        />,
    );
}

/**
 * 숨겨진 파일 입력(공용 업로드 / 개별 업로드)을 가져옵니다.
 * @param container render 결과의 컨테이너
 * @param index SHARED_INPUT 또는 USER_INPUT
 * @returns 파일 입력 요소
 */
function getFileInput(container: HTMLElement, index: number): HTMLInputElement {
    const input =
        container.querySelectorAll<HTMLInputElement>('input[type="file"]')[
            index
        ];
    if (!input) throw new Error("파일 입력을 찾을 수 없습니다.");
    return input;
}

/**
 * 사원 이름이 표시된 행(펼침 버튼 영역) 요소를 가져옵니다.
 * @param username 사원 이름
 * @returns 사원 행 요소
 */
function getUserRow(username: string): HTMLElement {
    const row = screen
        .getByText(username)
        .closest<HTMLElement>(".overflow-hidden");
    if (!row) throw new Error(`사원 행을 찾을 수 없습니다: ${username}`);
    return row;
}

/**
 * 최고관리자 화면의 회사 카드 버튼을 회사일련번호로 가져옵니다.
 * @param companyId 회사일련번호
 * @returns 회사 카드 버튼 요소
 */
function getCompanyCardById(companyId: number): HTMLElement {
    const button = screen
        .getByText(`사번: ${companyId}`)
        .closest<HTMLElement>("button");
    if (!button) throw new Error(`회사 카드를 찾을 수 없습니다: ${companyId}`);
    return button;
}

/**
 * 회사명이 표시될 때까지 기다린 뒤 회사 카드 버튼을 반환합니다.
 * 다른 회사 카드는 사원 목록 조회 후에 나타납니다.
 * @param companyName 회사명
 * @returns 회사 카드 버튼 요소
 */
async function findCompanyCard(companyName: string): Promise<HTMLElement> {
    await screen.findByText(companyName);
    const button = screen.getByText(companyName).closest<HTMLElement>("button");
    if (!button)
        throw new Error(`회사 카드를 찾을 수 없습니다: ${companyName}`);
    return button;
}

/**
 * 계정 생성 폼 요소를 가져옵니다.
 * @returns 폼 요소
 */
function getAccountForm(): HTMLFormElement {
    const form = screen.getByPlaceholderText("사원 성명 입력").closest("form");
    if (!form) throw new Error("계정 생성 폼을 찾을 수 없습니다.");
    return form;
}

/**
 * 계정 생성 모달을 열고 입력값을 채웁니다.
 * @param values 입력할 값
 */
function fillAccountForm(values: typeof VALID_ACCOUNT) {
    fireEvent.click(screen.getByRole("button", { name: "계정 생성" }));
    fireEvent.change(screen.getByPlaceholderText("예: 20260104"), {
        target: { value: values.employeeId },
    });
    fireEvent.change(screen.getByPlaceholderText("사원 성명 입력"), {
        target: { value: values.username },
    });
    fireEvent.change(screen.getByPlaceholderText("employee@mes-factory.com"), {
        target: { value: values.email },
    });
    fireEvent.change(screen.getByPlaceholderText("예: Password1!"), {
        target: { value: values.password },
    });
    fireEvent.change(screen.getByPlaceholderText("비밀번호 다시 입력"), {
        target: { value: values.confirmPassword },
    });
}

describe("AdminDashboard", () => {
    beforeEach(() => {
        resetNavigationMocks();
        vi.mocked(isSessionExpired).mockImplementation(
            (error) => isHTTPError(error) && error.response.status === 401,
        );
        // 오류 메시지는 테스트에서 지정한 기본 안내 문구가 그대로 표시되도록 대체
        vi.mocked(extractErrorMessage).mockImplementation(
            async (_error, fallback) => fallback,
        );
        vi.mocked(fetchCompanySharedFiles).mockImplementation(
            async (companyId) =>
                companyId === 10 ? [...SHARED_FILES] : [...OTHER_SHARED_FILES],
        );
        vi.mocked(fetchAdminUsers).mockResolvedValue(ALL_USERS);
        vi.mocked(fetchAllCompanyFilesByEmployeeMap).mockResolvedValue({
            20260101: [PERSONAL_FILE],
            20260102: [],
        });
        vi.mocked(fetchUserPersonalFilesForAdmin).mockResolvedValue([
            PERSONAL_FILE,
        ]);
        vi.mocked(getStoredSharedFiles).mockReturnValue([]);
        vi.mocked(getStoredPersonalFiles).mockReturnValue([]);
        vi.mocked(uploadFiles).mockResolvedValue({ uploaded: [], failed: [] });
        vi.mocked(createAdminUser).mockResolvedValue("ok");
        vi.mocked(deleteAdminUser).mockResolvedValue("ok");
        vi.mocked(deleteFile).mockResolvedValue({
            fileId: null,
            message: "ok",
            deletedAt: null,
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe("초기 렌더링", () => {
        it("관리자는 사용자 이름과 공용 문서, 소속 사원 목록을 보여주는가?", () => {
            renderAdmin();

            expect(screen.getByText("김관리 님")).toBeDefined();
            expect(screen.getByText("품질기준.pdf")).toBeDefined();
            expect(screen.getByText("총 2건")).toBeDefined();
            expect(screen.getByText("홍길동")).toBeDefined();
            expect(screen.getByText("이순신")).toBeDefined();
            // 최고관리자와 다른 회사 사원은 목록에서 제외
            expect(screen.queryByText("박다른")).toBeNull();
            expect(screen.getByText("총 3명")).toBeDefined();
        });

        it("본인 계정 행에는 본인 표시를 붙이는가?", () => {
            renderAdmin();

            expect(
                within(getUserRow("김관리")).getByText("본인"),
            ).toBeDefined();
            expect(within(getUserRow("홍길동")).queryByText("본인")).toBeNull();
        });

        it("일반 관리자에게는 회사 목록 섹션을 보여주지 않는가?", () => {
            renderAdmin();

            expect(screen.queryByText("등록된 회사 목록")).toBeNull();
        });

        it("관리자 권한이 없으면 채팅 화면으로 이동하는가?", () => {
            renderAdmin({ userInfo: { ...MANAGER, role: "ROLE_USER" } });

            expect(routerMock.replace).toHaveBeenCalledWith("/chat");
            expect(fetchCompanySharedFiles).not.toHaveBeenCalled();
        });

        it("SSR 초기 데이터가 없으면 불러오는 중 문구 후 목록을 보여주는가?", async () => {
            renderAdmin({ noInitialData: true });

            expect(
                screen.getByText("공용 문서 목록을 불러오는 중입니다..."),
            ).toBeDefined();
            expect(await screen.findByText("품질기준.pdf")).toBeDefined();
        });

        it("공용 파일 목록 조회에 실패하면 오류 배너를 보여주는가?", async () => {
            vi.mocked(fetchCompanySharedFiles).mockRejectedValue(
                createHttpError(500),
            );

            renderAdmin();

            expect(
                await screen.findByText(
                    "공용 데이터 파일 목록을 불러오지 못했습니다.",
                ),
            ).toBeDefined();
        });

        it("세션이 만료되면 로그인 페이지로 이동하는가?", async () => {
            renderAdmin();
            vi.mocked(fetchAdminUsers).mockRejectedValueOnce(
                createHttpError(401),
            );

            fireEvent.click(screen.getByTitle("사원 목록 새로고침"));

            await waitFor(() =>
                expect(routerMock.push).toHaveBeenCalledWith("/login"),
            );
        });

        it("사원 목록 새로고침에 실패하면 오류 배너를 보여주는가?", async () => {
            renderAdmin();
            vi.mocked(fetchAdminUsers).mockRejectedValueOnce(
                new Error("network"),
            );

            fireEvent.click(screen.getByTitle("사원 목록 새로고침"));

            expect(
                await screen.findByText("사원 목록을 불러오지 못했습니다."),
            ).toBeDefined();
        });
    });

    describe("공용 문서 업로드일 표시", () => {
        const UPLOADED_AT = "2026-01-01T00:00:00Z";
        const DATED_SHARED_FILE = {
            ...SHARED_FILES[0],
            uploadedAt: UPLOADED_AT,
        };

        it("서버 렌더링 결과에는 공용 파일 업로드일을 포함하지 않는가?", () => {
            const html = renderToString(
                <AdminDashboard
                    userInfo={MANAGER}
                    initialData={createInitialData({
                        sharedFiles: [DATED_SHARED_FILE],
                    })}
                />,
            );

            expect(html).toContain("품질기준.pdf");
            expect(html).not.toContain(
                formatCreatedDate(parseDateTime(UPLOADED_AT)),
            );
        });

        it("클라이언트 렌더링에서는 공용 파일 업로드일을 보여주는가?", async () => {
            const uploadedAt = parseDateTime(UPLOADED_AT);
            vi.mocked(fetchCompanySharedFiles).mockResolvedValue([
                { ...SHARED_FILES[0], uploadedAt },
            ]);

            renderAdmin({
                initialData: createInitialData({
                    sharedFiles: [DATED_SHARED_FILE],
                }),
            });

            expect(
                await screen.findByText(formatCreatedDate(uploadedAt)),
            ).toBeDefined();
        });
    });

    describe("최고관리자 회사 전환", () => {
        it("등록된 회사 목록과 회사별 사원 수를 보여주는가?", async () => {
            renderAdmin({ userInfo: MASTER });

            expect(screen.getByText("등록된 회사 목록")).toBeDefined();
            expect(await screen.findByText("총 2개")).toBeDefined();
            expect(screen.getByText("3명")).toBeDefined();
            expect(screen.getByText("1명")).toBeDefined();
            expect(await findCompanyCard("다른 회사")).toBeDefined();
        });

        it("다른 회사를 선택하면 해당 회사의 공용 파일과 사원 목록으로 전환하는가?", async () => {
            renderAdmin({ userInfo: MASTER });

            fireEvent.click(await findCompanyCard("다른 회사"));

            expect(await screen.findByText("다른회사자료.pdf")).toBeDefined();
            expect(await screen.findByText("박다른")).toBeDefined();
            expect(screen.queryByText("품질기준.pdf")).toBeNull();
            expect(fetchCompanySharedFiles).toHaveBeenLastCalledWith(20);
        });

        it("이미 선택된 회사를 다시 누르면 요청을 보내지 않는가?", () => {
            renderAdmin({ userInfo: MASTER });
            const callCount = vi.mocked(fetchCompanySharedFiles).mock.calls
                .length;

            fireEvent.click(getCompanyCardById(10));

            expect(vi.mocked(fetchCompanySharedFiles).mock.calls.length).toBe(
                callCount,
            );
        });

        it("이전 회사의 늦은 응답은 현재 회사의 공용 파일을 덮어쓰지 않는가?", async () => {
            renderAdmin({ userInfo: MASTER });
            const pending = createDeferred<UploadedFile[]>();
            vi.mocked(fetchCompanySharedFiles).mockReturnValueOnce(
                pending.promise,
            );

            // 회사 A(10) 새로고침 요청이 응답하기 전에 회사 B(20)로 전환
            fireEvent.click(screen.getByTitle("공용 파일 목록 새로고침"));
            fireEvent.click(await findCompanyCard("다른 회사"));
            expect(await screen.findByText("다른회사자료.pdf")).toBeDefined();

            await act(async () => {
                pending.resolve([
                    { id: "a1", name: "회사A자료.pdf", size: "1KB" },
                ]);
            });

            expect(screen.queryByText("회사A자료.pdf")).toBeNull();
            expect(screen.getByText("다른회사자료.pdf")).toBeDefined();
        });
    });

    describe("공용 문서 업로드", () => {
        it("허용되지 않은 확장자는 업로드하지 않고 안내하는가?", () => {
            const { container } = renderAdmin();
            const file = new File(["data"], "악성.exe");

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [file] },
            });

            expect(
                screen.getByText(
                    "'악성.exe': 지원하지 않는 확장자입니다. (PDF, DOCX, XLSX, PPTX, CSV만 가능)",
                ),
            ).toBeDefined();
            expect(uploadFiles).not.toHaveBeenCalled();
        });

        it("10MB 를 초과하는 파일은 업로드하지 않고 안내하는가?", () => {
            const { container } = renderAdmin();
            const file = new File(["data"], "대용량.pdf");
            Object.defineProperty(file, "size", {
                value: 10 * 1024 * 1024 + 1,
            });

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [file] },
            });

            expect(
                screen.getByText(
                    "'대용량.pdf': 파일 크기는 10MB를 초과할 수 없습니다.",
                ),
            ).toBeDefined();
            expect(uploadFiles).not.toHaveBeenCalled();
        });

        it("정확히 10MB 인 파일은 허용하는가?", () => {
            const { container } = renderAdmin();
            const file = new File(["data"], "경계값.pdf");
            Object.defineProperty(file, "size", { value: 10 * 1024 * 1024 });

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [file] },
            });

            expect(uploadFiles).toHaveBeenCalledWith(
                [file],
                true,
                undefined,
                10,
            );
        });

        it("같은 이름의 공용 파일이 있으면 중복 안내 모달을 띄우고 업로드하지 않는가?", () => {
            const { container } = renderAdmin();
            const file = new File(["data"], "품질기준.PDF");

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [file] },
            });

            expect(screen.getByText("이미 존재하는 파일입니다.")).toBeDefined();
            expect(screen.getByText("• 품질기준.PDF")).toBeDefined();
            expect(
                screen.getByText("이미 존재하는 파일입니다: 품질기준.PDF"),
            ).toBeDefined();
            expect(uploadFiles).not.toHaveBeenCalled();

            fireEvent.click(screen.getByRole("button", { name: "확인" }));

            expect(screen.queryByText("이미 존재하는 파일입니다.")).toBeNull();
        });

        it("중복이 아닌 파일만 업로드하고 성공 메시지와 목록을 갱신하는가?", async () => {
            vi.mocked(uploadFiles).mockResolvedValue({
                uploaded: [{ id: "n1", name: "신규자료.pdf", size: "100KB" }],
                failed: [],
            });
            const { container } = renderAdmin();
            const duplicate = new File(["a"], "품질기준.pdf");
            const fresh = new File(["b"], "신규자료.pdf");

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [duplicate, fresh] },
            });

            expect(
                await screen.findByText(
                    "회사일련번호 10 공용 데이터 파일 1건이 업로드 및 파싱 완료되었습니다. 해당 회사 모든 사용자의 AI 대화에 자동 반영됩니다.",
                ),
            ).toBeDefined();
            expect(uploadFiles).toHaveBeenCalledWith(
                [fresh],
                true,
                undefined,
                10,
            );
            expect(screen.getByText("신규자료.pdf")).toBeDefined();
            expect(setStoredSharedFiles).toHaveBeenCalledWith(
                10,
                expect.arrayContaining([expect.objectContaining({ id: "n1" })]),
            );
        });

        it("서버가 중복으로 판정한 파일은 중복 안내 모달에 표시하는가?", async () => {
            vi.mocked(uploadFiles).mockResolvedValue({
                uploaded: [],
                failed: [
                    {
                        name: "서버중복.pdf",
                        reason: "이미 존재하는 파일입니다.",
                    },
                ],
            });
            const { container } = renderAdmin();

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [new File(["a"], "서버중복.pdf")] },
            });

            expect(await screen.findByText("• 서버중복.pdf")).toBeDefined();
            expect(
                screen.getByText("서버중복.pdf: 이미 존재하는 파일입니다."),
            ).toBeDefined();
        });

        it("업로드 실패 사유를 배너에 표시하는가?", async () => {
            vi.mocked(uploadFiles).mockResolvedValue({
                uploaded: [],
                failed: [
                    {
                        name: "깨진파일.csv",
                        reason: "파일 형식이 올바르지 않습니다.",
                    },
                ],
            });
            const { container } = renderAdmin();

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [new File(["a"], "깨진파일.csv")] },
            });

            expect(
                await screen.findByText(
                    "깨진파일.csv: 파일 형식이 올바르지 않습니다.",
                ),
            ).toBeDefined();
        });

        it("업로드 요청이 예외로 끝나면 기본 안내 메시지를 보여주는가?", async () => {
            vi.mocked(uploadFiles).mockRejectedValue(new Error("network"));
            const { container } = renderAdmin();

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [new File(["a"], "신규.pdf")] },
            });

            expect(
                await screen.findByText(
                    "공용 데이터 파일 업로드 중 오류가 발생했습니다.",
                ),
            ).toBeDefined();
        });

        it("업로드 중에는 버튼 문구를 업로드 중으로 바꾸는가?", async () => {
            const pending = createDeferred<{
                uploaded: UploadedFile[];
                failed: { name: string; reason: string }[];
            }>();
            vi.mocked(uploadFiles).mockReturnValue(pending.promise);
            const { container } = renderAdmin();

            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [new File(["a"], "신규.pdf")] },
            });

            expect(await screen.findByText("업로드 중...")).toBeDefined();

            await act(async () => {
                pending.resolve({ uploaded: [], failed: [] });
            });
            expect(screen.queryByText("업로드 중...")).toBeNull();
        });
    });

    describe("사원별 개별 파일", () => {
        it("사원 행을 누르면 개별 파일 목록을 서버에서 조회해 보여주는가?", async () => {
            renderAdmin({
                initialData: createInitialData({ userFilesMap: {} }),
            });

            fireEvent.click(screen.getByText("홍길동"));

            expect(fetchUserPersonalFilesForAdmin).toHaveBeenCalledWith(
                20260101,
                10,
            );
            expect(await screen.findByText("개인메모.docx")).toBeDefined();
        });

        it("펼친 사원 행을 다시 누르면 목록을 접는가?", async () => {
            renderAdmin();
            await flushAsync();

            fireEvent.click(screen.getByText("홍길동"));
            expect(await screen.findByText("개인메모.docx")).toBeDefined();

            fireEvent.click(screen.getByText("홍길동"));
            expect(screen.queryByText("개인메모.docx")).toBeNull();
        });

        it("개별 파일을 업로드하면 대상 사원 ID 로 업로드하고 목록에 추가하는가?", async () => {
            vi.mocked(uploadFiles).mockResolvedValue({
                uploaded: [{ id: "p2", name: "신규메모.pdf", size: "5KB" }],
                failed: [],
            });
            const { container } = renderAdmin();
            await flushAsync();
            const file = new File(["a"], "신규메모.pdf");

            fireEvent.click(screen.getByText("홍길동"));
            // 목록 조회가 끝나야 업로드 결과가 조회 응답에 덮어써지지 않음
            await waitFor(() =>
                expect(screen.queryByText(/파일 목록을 조회하고/)).toBeNull(),
            );
            fireEvent.click(
                screen.getByRole("button", { name: "개별 파일 추가" }),
            );
            fireEvent.change(getFileInput(container, USER_INPUT), {
                target: { files: [file] },
            });

            expect(uploadFiles).toHaveBeenCalledWith(
                [file],
                false,
                20260101,
                10,
            );
            expect(
                await screen.findByText(
                    "사번 20260101 사용자의 개별 파일 1건이 추가되었습니다.",
                ),
            ).toBeDefined();
            expect(await screen.findByText("신규메모.pdf")).toBeDefined();
        });

        it("같은 이름의 개별 파일이 있으면 중복 안내 모달을 띄우고 업로드하지 않는가?", () => {
            const { container } = renderAdmin();

            fireEvent.click(screen.getByText("홍길동"));
            fireEvent.click(
                screen.getByRole("button", { name: "개별 파일 추가" }),
            );
            fireEvent.change(getFileInput(container, USER_INPUT), {
                target: { files: [new File(["a"], "개인메모.docx")] },
            });

            expect(
                screen.getByText("이미 업로드한 파일이 존재합니다."),
            ).toBeDefined();
            expect(uploadFiles).not.toHaveBeenCalled();
        });

        it("개별 파일도 확장자 검증을 거치는가?", () => {
            const { container } = renderAdmin();

            fireEvent.click(screen.getByText("홍길동"));
            fireEvent.click(
                screen.getByRole("button", { name: "개별 파일 추가" }),
            );
            fireEvent.change(getFileInput(container, USER_INPUT), {
                target: { files: [new File(["a"], "메모.txt")] },
            });

            expect(
                screen.getByText(
                    "'메모.txt': 지원하지 않는 확장자입니다. (PDF, DOCX, XLSX, PPTX, CSV만 가능)",
                ),
            ).toBeDefined();
            expect(uploadFiles).not.toHaveBeenCalled();
        });
    });

    describe("삭제 확인 모달", () => {
        it("사용자 삭제 확인에서 아니오를 누르면 닫고 삭제하지 않는가?", () => {
            renderAdmin();

            fireEvent.click(
                within(getUserRow("홍길동")).getByTitle("해당 사용자 삭제"),
            );

            expect(
                screen.getByText("해당 사용자를 삭제하시겠습니까?"),
            ).toBeDefined();
            expect(screen.getByText("홍길동 (20260101)")).toBeDefined();

            fireEvent.click(screen.getByRole("button", { name: "아니오" }));

            expect(
                screen.queryByText("해당 사용자를 삭제하시겠습니까?"),
            ).toBeNull();
            expect(deleteAdminUser).not.toHaveBeenCalled();
        });

        it("관리자가 사용자 삭제를 확인하면 사번만 전달해 삭제하고 목록에서 제거하는가?", async () => {
            renderAdmin();

            fireEvent.click(
                within(getUserRow("홍길동")).getByTitle("해당 사용자 삭제"),
            );
            fireEvent.click(screen.getByRole("button", { name: "예" }));

            await waitFor(() =>
                expect(screen.queryByText("홍길동")).toBeNull(),
            );
            expect(deleteAdminUser).toHaveBeenCalledWith(20260101);
            expect(
                screen.getByText(
                    "홍길동(사번: 20260101) 계정이 삭제되었습니다.",
                ),
            ).toBeDefined();
        });

        it("최고관리자는 본인 회사 사용자를 삭제할 때 대상 회사 번호를 함께 전달하는가?", async () => {
            renderAdmin({ userInfo: MASTER });

            fireEvent.click(
                within(getUserRow("홍길동")).getByTitle("해당 사용자 삭제"),
            );
            fireEvent.click(screen.getByRole("button", { name: "예" }));

            await waitFor(() =>
                expect(deleteAdminUser).toHaveBeenCalledWith(20260101, 10),
            );
        });

        it("최고관리자가 다른 회사를 선택한 뒤 삭제하면 해당 사용자의 회사 번호를 전달하는가?", async () => {
            renderAdmin({ userInfo: MASTER });

            fireEvent.click(await findCompanyCard("다른 회사"));
            fireEvent.click(
                within(await findUserRow("박다른")).getByTitle(
                    "해당 사용자 삭제",
                ),
            );
            fireEvent.click(screen.getByRole("button", { name: "예" }));

            await waitFor(() =>
                expect(deleteAdminUser).toHaveBeenCalledWith(20260202, 20),
            );
        });

        it("공용 파일 삭제를 확인하면 파일을 삭제하고 목록에서 제거하는가?", async () => {
            renderAdmin();

            fireEvent.click(screen.getAllByTitle("공용 데이터 파일 삭제")[0]);
            expect(
                screen.getByText("해당 파일을 삭제하시겠습니까?"),
            ).toBeDefined();
            fireEvent.click(screen.getByRole("button", { name: "예" }));

            await waitFor(() =>
                expect(screen.queryByText("품질기준.pdf")).toBeNull(),
            );
            expect(deleteFile).toHaveBeenCalledWith("s1");
            expect(
                screen.getByText(
                    "공용 데이터 파일 '품질기준.pdf'이(가) 삭제되었습니다.",
                ),
            ).toBeDefined();
        });

        it("삭제 요청이 실패하면 오류 배너를 보여주고 모달을 닫는가?", async () => {
            vi.mocked(deleteFile).mockRejectedValue(new Error("network"));
            renderAdmin();

            fireEvent.click(screen.getAllByTitle("공용 데이터 파일 삭제")[0]);
            fireEvent.click(screen.getByRole("button", { name: "예" }));

            expect(
                await screen.findByText("삭제 처리 중 오류가 발생했습니다."),
            ).toBeDefined();
            expect(
                screen.queryByText("해당 파일을 삭제하시겠습니까?"),
            ).toBeNull();
        });

        it("개별 파일 삭제를 확인하면 해당 파일만 삭제하는가?", async () => {
            renderAdmin();
            await flushAsync();

            fireEvent.click(screen.getByText("홍길동"));
            fireEvent.click(await screen.findByTitle("해당 파일만 삭제"));
            fireEvent.click(screen.getByRole("button", { name: "예" }));

            await waitFor(() =>
                expect(screen.queryByText("개인메모.docx")).toBeNull(),
            );
            expect(deleteFile).toHaveBeenCalledWith("p1");
            expect(
                screen.getByText("'개인메모.docx' 파일이 삭제되었습니다."),
            ).toBeDefined();
        });

        it("Escape 키로 삭제 확인 모달을 닫는가?", () => {
            renderAdmin();

            fireEvent.click(
                within(getUserRow("홍길동")).getByTitle("해당 사용자 삭제"),
            );
            fireEvent.keyDown(screen.getByRole("button", { name: "아니오" }), {
                key: "Escape",
            });

            expect(
                screen.queryByText("해당 사용자를 삭제하시겠습니까?"),
            ).toBeNull();
        });

        it("배경을 클릭하면 삭제 확인 모달을 닫는가?", () => {
            renderAdmin();

            fireEvent.click(
                within(getUserRow("홍길동")).getByTitle("해당 사용자 삭제"),
            );
            fireEvent.click(
                screen
                    .getByText("해당 사용자를 삭제하시겠습니까?")
                    .closest(".fixed") as HTMLElement,
            );

            expect(
                screen.queryByText("해당 사용자를 삭제하시겠습니까?"),
            ).toBeNull();
        });

        it("삭제 처리 중에는 Escape 와 배경 클릭으로 모달이 닫히지 않는가?", async () => {
            const pending = createDeferred<string>();
            vi.mocked(deleteAdminUser).mockReturnValue(pending.promise);
            renderAdmin();

            fireEvent.click(
                within(getUserRow("홍길동")).getByTitle("해당 사용자 삭제"),
            );
            fireEvent.click(screen.getByRole("button", { name: "예" }));
            expect(await screen.findByText("삭제 중...")).toBeDefined();

            fireEvent.keyDown(screen.getByText("삭제 중..."), {
                key: "Escape",
            });
            fireEvent.click(
                screen
                    .getByText("해당 사용자를 삭제하시겠습니까?")
                    .closest(".fixed") as HTMLElement,
            );

            expect(
                screen.getByText("해당 사용자를 삭제하시겠습니까?"),
            ).toBeDefined();

            await act(async () => {
                pending.resolve("ok");
            });
        });
    });

    describe("계정 생성", () => {
        it("계정 생성 모달에 고정된 회사 번호를 보여주고 수정할 수 없게 하는가?", () => {
            renderAdmin();

            fireEvent.click(screen.getByRole("button", { name: "계정 생성" }));

            const companyInput = screen.getByDisplayValue(
                "10 (테스트 회사)",
            ) as HTMLInputElement;
            expect(companyInput.disabled).toBe(true);
        });

        it("올바른 값을 입력하면 하위관리자 계정을 생성하고 목록을 다시 조회하는가?", async () => {
            renderAdmin();
            const fetchCallCount = vi.mocked(fetchAdminUsers).mock.calls.length;
            fillAccountForm(VALID_ACCOUNT);

            fireEvent.submit(getAccountForm());

            expect(createAdminUser).toHaveBeenCalledWith({
                companyId: 10,
                employeeId: 20260104,
                username: "신입사원",
                email: "new@test.com",
                password: "Password1!",
                role: "ROLE_USER",
            });
            expect(
                await screen.findByText(
                    "신입사원(사번: 20260104) 하위관리자 계정이 생성되었습니다.",
                ),
            ).toBeDefined();
            expect(screen.queryByText("사용자 계정 추가")).toBeNull();
            expect(
                vi.mocked(fetchAdminUsers).mock.calls.length,
            ).toBeGreaterThan(fetchCallCount);
        });

        it("사원번호가 숫자가 아니면 오류를 보여주는가?", () => {
            renderAdmin();
            fillAccountForm({ ...VALID_ACCOUNT, employeeId: "abc" });

            fireEvent.submit(getAccountForm());

            expect(
                screen.getByText("유효한 사원번호(숫자)를 입력해주세요."),
            ).toBeDefined();
            expect(createAdminUser).not.toHaveBeenCalled();
        });

        it("이름이 공백뿐이면 오류를 보여주는가?", () => {
            renderAdmin();
            fillAccountForm({ ...VALID_ACCOUNT, username: "   " });

            fireEvent.submit(getAccountForm());

            expect(screen.getByText("사원 이름을 입력해주세요.")).toBeDefined();
            expect(createAdminUser).not.toHaveBeenCalled();
        });

        it("이메일에 @ 가 없으면 오류를 보여주는가?", () => {
            renderAdmin();
            fillAccountForm({ ...VALID_ACCOUNT, email: "invalid-email" });

            fireEvent.submit(getAccountForm());

            expect(
                screen.getByText("유효한 사내 이메일 형식을 입력해주세요."),
            ).toBeDefined();
            expect(createAdminUser).not.toHaveBeenCalled();
        });

        it.each([
            ["8자 미만", "short1!"],
            ["영문이 없는 경우", "12345678!"],
            ["숫자가 없는 경우", "abcdefgh!"],
            ["허용되지 않은 특수문자", "Passw0rd^"],
        ])(
            "비밀번호가 정책을 벗어나면 오류를 보여주는가?",
            (_label, password) => {
                renderAdmin();
                fillAccountForm({
                    ...VALID_ACCOUNT,
                    password,
                    confirmPassword: password,
                });

                fireEvent.submit(getAccountForm());

                expect(screen.getByText(PASSWORD_MESSAGE)).toBeDefined();
                expect(createAdminUser).not.toHaveBeenCalled();
            },
        );

        it("비밀번호가 257자이면 거부하는가?", () => {
            renderAdmin();
            const password = `a1!${"a".repeat(254)}`;
            fillAccountForm({
                ...VALID_ACCOUNT,
                password,
                confirmPassword: password,
            });

            fireEvent.submit(getAccountForm());

            expect(screen.getByText(PASSWORD_MESSAGE)).toBeDefined();
            expect(createAdminUser).not.toHaveBeenCalled();
        });

        it("비밀번호가 256자이면 허용하는가?", async () => {
            renderAdmin();
            const password = `a1!${"a".repeat(253)}`;
            fillAccountForm({
                ...VALID_ACCOUNT,
                password,
                confirmPassword: password,
            });

            fireEvent.submit(getAccountForm());

            await waitFor(() =>
                expect(createAdminUser).toHaveBeenCalledWith(
                    expect.objectContaining({ password }),
                ),
            );
        });

        it("비밀번호 재입력이 다르면 오류를 보여주는가?", () => {
            renderAdmin();
            fillAccountForm({
                ...VALID_ACCOUNT,
                confirmPassword: "Password2!",
            });

            fireEvent.submit(getAccountForm());

            expect(
                screen.getByText(
                    "비밀번호와 비밀번호 재입력이 일치하지 않습니다.",
                ),
            ).toBeDefined();
            expect(createAdminUser).not.toHaveBeenCalled();
        });

        it("생성 요청이 실패하면 모달 안에 오류 문구를 보여주고 모달을 유지하는가?", async () => {
            vi.mocked(createAdminUser).mockRejectedValue(
                new Error("duplicate"),
            );
            renderAdmin();
            fillAccountForm(VALID_ACCOUNT);

            fireEvent.submit(getAccountForm());

            expect(
                await screen.findByText("계정 생성에 실패했습니다."),
            ).toBeDefined();
            expect(screen.getByText("사용자 계정 추가")).toBeDefined();
        });

        it("생성 중에는 버튼 문구를 바꾸고 Escape 와 배경 클릭으로 닫히지 않는가?", async () => {
            const pending = createDeferred<string>();
            vi.mocked(createAdminUser).mockReturnValue(pending.promise);
            renderAdmin();
            fillAccountForm(VALID_ACCOUNT);

            fireEvent.submit(getAccountForm());
            expect(await screen.findByText("생성 중...")).toBeDefined();

            fireEvent.keyDown(getAccountForm(), { key: "Escape" });
            fireEvent.click(
                screen
                    .getByText("사용자 계정 추가")
                    .closest(".fixed") as HTMLElement,
            );

            expect(screen.getByText("사용자 계정 추가")).toBeDefined();

            await act(async () => {
                pending.resolve("ok");
            });
        });

        it("취소 버튼과 Escape 키로 계정 생성 모달을 닫는가?", () => {
            renderAdmin();

            fireEvent.click(screen.getByRole("button", { name: "계정 생성" }));
            fireEvent.click(screen.getByRole("button", { name: "취소" }));
            expect(screen.queryByText("사용자 계정 추가")).toBeNull();

            fireEvent.click(screen.getByRole("button", { name: "계정 생성" }));
            fireEvent.keyDown(getAccountForm(), { key: "Escape" });
            expect(screen.queryByText("사용자 계정 추가")).toBeNull();
        });

        it("모달을 다시 열면 이전 오류 메시지를 지우는가?", () => {
            renderAdmin();
            fillAccountForm({ ...VALID_ACCOUNT, username: "" });
            fireEvent.submit(getAccountForm());
            expect(screen.getByText("사원 이름을 입력해주세요.")).toBeDefined();

            fireEvent.click(screen.getByRole("button", { name: "취소" }));
            fireEvent.click(screen.getByRole("button", { name: "계정 생성" }));

            expect(screen.queryByText("사원 이름을 입력해주세요.")).toBeNull();
        });

        it("비밀번호 안내 문구에 8-256자 조건을 표시하는가?", () => {
            renderAdmin();
            fireEvent.click(screen.getByRole("button", { name: "계정 생성" }));

            expect(
                screen.getByText("비밀번호 (8-256자, 영문·숫자·특수문자 포함)"),
            ).toBeDefined();
        });
    });

    describe("검색", () => {
        it("공용 파일명으로 검색하면 일치하는 파일만 보여주는가?", () => {
            renderAdmin();

            fireEvent.change(
                screen.getByPlaceholderText(
                    "공용 데이터 파일명 또는 확장자(PDF, DOCX, XLSX, CSV 등) 검색...",
                ),
                { target: { value: "설비" } },
            );

            expect(screen.getByText("설비목록.xlsx")).toBeDefined();
            expect(screen.queryByText("품질기준.pdf")).toBeNull();
        });

        it("검색 결과가 없으면 안내 문구를 보여주는가?", () => {
            renderAdmin();

            fireEvent.change(
                screen.getByPlaceholderText(
                    "공용 데이터 파일명 또는 확장자(PDF, DOCX, XLSX, CSV 등) 검색...",
                ),
                { target: { value: "없는파일" } },
            );

            expect(
                screen.getByText("'없는파일'의 검색 결과가 없습니다."),
            ).toBeDefined();
        });

        it("사원 검색은 이메일로도 찾을 수 있는가?", () => {
            renderAdmin();

            fireEvent.change(
                screen.getByPlaceholderText(
                    "사용자 이름, 사원번호, 이메일 검색...",
                ),
                { target: { value: "lee@" } },
            );

            expect(screen.getByText("이순신")).toBeDefined();
            expect(screen.queryByText("홍길동")).toBeNull();
        });

        it("검색어 지우기 버튼을 누르면 전체 목록을 다시 보여주는가?", () => {
            renderAdmin();
            const input = screen.getByPlaceholderText(
                "공용 데이터 파일명 또는 확장자(PDF, DOCX, XLSX, CSV 등) 검색...",
            );
            fireEvent.change(input, { target: { value: "설비" } });

            const clearButton = input.parentElement?.querySelector("button");
            if (!clearButton)
                throw new Error("검색 지우기 버튼을 찾을 수 없습니다.");
            fireEvent.click(clearButton);

            expect(screen.getByText("품질기준.pdf")).toBeDefined();
            expect(screen.getByText("설비목록.xlsx")).toBeDefined();
        });
    });

    describe("알림 배너", () => {
        it("배너의 닫기 버튼을 누르면 사라지는가?", () => {
            const { container } = renderAdmin();
            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [new File(["a"], "악성.exe")] },
            });
            const message = screen.getByText(/악성\.exe/);

            fireEvent.click(message.nextElementSibling as HTMLElement);

            expect(screen.queryByText(/악성\.exe/)).toBeNull();
        });

        it("4초가 지나면 자동으로 사라지는가?", () => {
            vi.useFakeTimers();
            const { container } = renderAdmin();
            fireEvent.change(getFileInput(container, SHARED_INPUT), {
                target: { files: [new File(["a"], "악성.exe")] },
            });
            expect(screen.getByText(/악성\.exe/)).toBeDefined();

            act(() => {
                vi.advanceTimersByTime(4000);
            });

            expect(screen.queryByText(/악성\.exe/)).toBeNull();
        });
    });
});

/**
 * 사원 행이 나타날 때까지 기다린 뒤 행 요소를 반환합니다.
 * @param username 사원 이름
 * @returns 사원 행 요소
 */
async function findUserRow(username: string): Promise<HTMLElement> {
    await screen.findByText(username);
    return getUserRow(username);
}
