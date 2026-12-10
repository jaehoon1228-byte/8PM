import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode, RefObject } from "react";
import DashboardForm from "@/components/DashboardForm";
import ChatSidebar from "@/components/dashboard/ChatSidebar";
import FileListPanel from "@/components/dashboard/FileListPanel";
import DuplicateFileModal from "@/components/dashboard/DuplicateFileModal";
import { useDashboardShell } from "@/components/dashboard/DashboardShellContext";
import { useDashboardError } from "@/hooks/useDashboardError";
import { useDashboardChat } from "@/hooks/useDashboardChat";
import { useDashboardFiles } from "@/hooks/useDashboardFiles";
import { fetchMyInfo } from "@/utils/dashboardApi";
import { applyThemeClass } from "@/utils/preferences";
import {
    routerMock,
    resetNavigationMocks,
} from "@/__tests__/helpers/nextNavigation";
import type { DashboardInitialData } from "@/types/dashboard";

vi.mock(
    "next/navigation",
    async () =>
        (await import("@/__tests__/helpers/nextNavigation")).nextNavigationMock,
);

vi.mock("@/components/dashboard/ChatSidebar", () => ({
    default: vi.fn(() => null),
}));

vi.mock("@/components/dashboard/FileListPanel", () => ({
    default: vi.fn(() => null),
}));

vi.mock("@/components/dashboard/DuplicateFileModal", () => ({
    default: vi.fn(() => null),
}));

vi.mock("@/components/dashboard/ProfileCard", async () => {
    const React = await import("react");
    return {
        default: ({
            onOpenSettings,
            userInfo,
        }: {
            onOpenSettings: () => void;
            userInfo?: { username: string };
        }) =>
            React.createElement(
                "button",
                { type: "button", onClick: onOpenSettings },
                `profile:${userInfo?.username ?? "none"}`,
            ),
    };
});

vi.mock("@/components/dashboard/ReplyToastBanner", async () => {
    const React = await import("react");
    return {
        default: ({
            onSelectSession,
            onDismiss,
        }: {
            onSelectSession: (id: string) => void;
            onDismiss: () => void;
        }) =>
            React.createElement(
                "div",
                null,
                React.createElement(
                    "button",
                    { type: "button", onClick: () => onSelectSession("s 1") },
                    "select",
                ),
                React.createElement(
                    "button",
                    { type: "button", onClick: onDismiss },
                    "dismiss",
                ),
            ),
    };
});

vi.mock("@/components/dashboard/SettingsModal", async () => {
    const React = await import("react");
    return {
        default: ({
            isOpen,
            onClose,
            onClearLocalCache,
        }: {
            isOpen: boolean;
            onClose: () => void;
            onClearLocalCache?: () => void;
        }) =>
            React.createElement(
                "div",
                null,
                React.createElement(
                    "span",
                    null,
                    isOpen ? "settings-open" : "settings-closed",
                ),
                React.createElement(
                    "button",
                    { type: "button", onClick: onClose },
                    "close-settings",
                ),
                React.createElement(
                    "button",
                    { type: "button", onClick: onClearLocalCache },
                    "clear-cache",
                ),
            ),
    };
});

vi.mock("@/hooks/useDashboardError", () => ({
    useDashboardError: vi.fn(),
}));

vi.mock("@/hooks/useDashboardChat", () => ({
    useDashboardChat: vi.fn(),
}));

vi.mock("@/hooks/useDashboardFiles", () => ({
    useDashboardFiles: vi.fn(),
}));

vi.mock("@/utils/dashboardApi", () => ({
    fetchMyInfo: vi.fn(),
}));

vi.mock("@/utils/preferences", () => ({
    applyThemeClass: vi.fn(),
    getPreferences: vi.fn(() => ({ darkMode: "dark", notifications: false })),
}));

/** 사용자 정보 (SSR 초기 데이터 형태) */
const serverUser = {
    companyId: 10,
    companyName: "테스트 회사",
    employeeId: 20260041,
    username: "홍길동",
    email: "hong@example.com",
    role: "ROLE_MANAGER",
    createdAt: "2026-01-01T00:00:00+09:00",
};

/** SSR 초기 데이터가 모두 있는 경우 */
const fullInitialData: DashboardInitialData = {
    userInfo: serverUser,
    chatSessions: [],
    files: [],
};

/** 채팅 훅 mock 반환값을 만듭니다. */
function createChatHookResult() {
    return {
        chatSessions: [],
        newChatResetKey: 0,
        replyBanner: null,
        setReplyBanner: vi.fn(),
        addSessionToSidebar: vi.fn(),
        getSessionTitle: vi.fn(),
        handleNewChat: vi.fn(),
        handleSelectChat: vi.fn(),
        handleDeleteChat: vi.fn(),
        clearChatState: vi.fn(),
    };
}

/** 파일 훅 mock 반환값을 만듭니다. */
function createFileHookResult(
    fileInputRef: RefObject<HTMLInputElement | null>,
) {
    return {
        uploadedFiles: [],
        isUploading: false,
        duplicateFileModal: null,
        setDuplicateFileModal: vi.fn(),
        fileInputRef,
        handleOpenFilePicker: vi.fn(),
        handleFileUpload: vi.fn(),
        handleRemoveFile: vi.fn(),
        clearFileState: vi.fn(),
    };
}

const handleApiError = vi.fn();
let fileInputRef: { current: HTMLInputElement | null };
let chatHook: ReturnType<typeof createChatHookResult>;
let fileHook: ReturnType<typeof createFileHookResult>;

/**
 * 대시보드 폼을 렌더링합니다.
 * @param initialData SSR 초기 데이터
 * @param children 중앙 채팅 슬롯 내용
 * @returns 렌더링 결과
 */
function renderForm(
    initialData?: DashboardInitialData,
    children: ReactNode = <div>채팅 영역</div>,
) {
    return render(
        <DashboardForm initialData={initialData}>{children}</DashboardForm>,
    );
}

describe("DashboardForm", () => {
    beforeEach(() => {
        resetNavigationMocks();
        fileInputRef = { current: null };
        chatHook = createChatHookResult();
        fileHook = createFileHookResult(fileInputRef);
        vi.mocked(useDashboardError).mockReturnValue({
            handleApiError,
        } as never);
        vi.mocked(useDashboardChat).mockReturnValue(chatHook as never);
        vi.mocked(useDashboardFiles).mockReturnValue(fileHook as never);
        vi.mocked(fetchMyInfo).mockResolvedValue(serverUser as never);
    });

    it("children 을 중앙 채팅 슬롯에 렌더링하는가?", () => {
        renderForm(fullInitialData, <div>채팅 영역</div>);

        expect(screen.getByText("채팅 영역")).toBeTruthy();
    });

    it("마운트 시 저장된 다크 모드 설정을 html 클래스에 적용하는가?", () => {
        renderForm(fullInitialData);

        expect(applyThemeClass).toHaveBeenCalledWith("dark");
    });

    it("SSR 사용자 정보가 있으면 내 정보를 다시 조회하지 않는가?", () => {
        renderForm(fullInitialData);

        expect(fetchMyInfo).not.toHaveBeenCalled();
        expect(screen.getByText("profile:홍길동")).toBeTruthy();
    });

    it("SSR 사용자 정보가 없으면 내 정보를 조회해 프로필에 반영하는가?", async () => {
        renderForm({ userInfo: null, chatSessions: null, files: null });

        expect(await screen.findByText("profile:홍길동")).toBeTruthy();
        expect(fetchMyInfo).toHaveBeenCalledTimes(1);
    });

    it("내 정보 조회에 실패하면 공통 오류 처리기로 넘기는가?", async () => {
        const error = new Error("fail");
        vi.mocked(fetchMyInfo).mockRejectedValue(error);

        renderForm({ userInfo: null, chatSessions: null, files: null });

        await waitFor(() => {
            expect(handleApiError).toHaveBeenCalledWith(
                error,
                "사용자 정보 조회에 실패했습니다.",
            );
        });
    });

    it("SSR 대화방 목록이 없으면 채팅 훅이 목록을 직접 조회하도록 설정하는가?", () => {
        renderForm({ userInfo: serverUser, chatSessions: null, files: null });

        expect(useDashboardChat).toHaveBeenCalledWith(
            expect.objectContaining({
                initialSessions: [],
                shouldFetchSessions: true,
            }),
        );
    });

    it("SSR 대화방 목록이 있으면 조회하지 않고 초기값으로 사용하는가?", () => {
        renderForm(fullInitialData);

        expect(useDashboardChat).toHaveBeenCalledWith(
            expect.objectContaining({
                initialSessions: [],
                shouldFetchSessions: false,
                employeeId: 20260041,
            }),
        );
    });

    it("파일 입력은 숨겨진 다중 선택 input 으로 렌더링되고 ref 에 연결되는가?", () => {
        const { container } = renderForm(fullInitialData);

        const input = container.querySelector("input[type='file']");
        expect(input).toBeTruthy();
        expect(input?.getAttribute("accept")).toBe(
            ".pdf,.docx,.xlsx,.pptx,.csv",
        );
        expect((input as HTMLInputElement).multiple).toBe(true);
        expect(fileInputRef.current).toBe(input);
    });

    it("파일을 선택하면 파일 업로드 핸들러를 호출하는가?", () => {
        const { container } = renderForm(fullInitialData);
        const input = container.querySelector(
            "input[type='file']",
        ) as HTMLInputElement;

        fireEvent.change(input);

        expect(fileHook.handleFileUpload).toHaveBeenCalledTimes(1);
    });

    it("프로필 카드에서 설정을 열고 모달에서 닫을 수 있는가?", () => {
        renderForm(fullInitialData);

        expect(screen.getByText("settings-closed")).toBeTruthy();

        fireEvent.click(screen.getByText("profile:홍길동"));
        expect(screen.getByText("settings-open")).toBeTruthy();

        fireEvent.click(screen.getByText("close-settings"));
        expect(screen.getByText("settings-closed")).toBeTruthy();
    });

    it("설정 모달의 로컬 캐시 초기화는 채팅 및 파일 상태를 모두 비우는가?", () => {
        renderForm(fullInitialData);

        fireEvent.click(screen.getByText("clear-cache"));

        expect(chatHook.clearChatState).toHaveBeenCalledTimes(1);
        expect(fileHook.clearFileState).toHaveBeenCalledTimes(1);
    });

    it("답변 알림 배너에서 대화방을 선택하면 설정을 닫고 해당 채팅 경로로 이동하는가?", () => {
        renderForm(fullInitialData);
        fireEvent.click(screen.getByText("profile:홍길동"));

        fireEvent.click(screen.getByText("select"));

        expect(screen.getByText("settings-closed")).toBeTruthy();
        expect(chatHook.setReplyBanner).toHaveBeenCalledWith(null);
        expect(routerMock.push).toHaveBeenCalledWith("/chat/s%201");
    });

    it("답변 알림 배너를 닫으면 배너 상태를 비우는가?", () => {
        renderForm(fullInitialData);

        fireEvent.click(screen.getByText("dismiss"));

        expect(chatHook.setReplyBanner).toHaveBeenCalledWith(null);
    });

    it("하위 컴포넌트가 사용할 셸 컨텍스트 값을 제공하는가?", () => {
        const shell: { value?: ReturnType<typeof useDashboardShell> } = {};
        function Consumer() {
            shell.value = useDashboardShell();
            return null;
        }

        renderForm(fullInitialData, <Consumer />);

        expect(shell.value?.companyName).toBe("테스트 회사");
        expect(shell.value?.newChatResetKey).toBe(0);
        expect(shell.value?.openFilePicker).toBe(fileHook.handleOpenFilePicker);
        expect(shell.value?.addSessionToSidebar).toBe(
            chatHook.addSessionToSidebar,
        );
        expect(shell.value?.getSessionTitle).toBe(chatHook.getSessionTitle);
        expect(shell.value?.handleApiError).toBe(handleApiError);
        expect(shell.value?.isSettingsOpenRef.current).toBe(false);
    });

    it("사이드바, 파일 패널, 중복 파일 모달에 상태를 전달하는가?", () => {
        renderForm(fullInitialData);

        expect(vi.mocked(ChatSidebar).mock.calls[0][0]).toEqual(
            expect.objectContaining({
                chatSessions: [],
                onNewChat: chatHook.handleNewChat,
            }),
        );
        expect(vi.mocked(FileListPanel).mock.calls[0][0]).toEqual(
            expect.objectContaining({
                uploadedFiles: [],
                isUploading: false,
                onRemoveFile: fileHook.handleRemoveFile,
            }),
        );
        expect(vi.mocked(DuplicateFileModal).mock.calls[0][0]).toEqual(
            expect.objectContaining({ duplicateNames: null }),
        );
    });
});
