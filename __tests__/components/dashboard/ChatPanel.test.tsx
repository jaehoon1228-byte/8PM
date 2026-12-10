import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import ChatPanel from "@/components/dashboard/ChatPanel";
import type { ChatSession, Message } from "@/types/dashboard";
import { formatTime } from "@/utils/endpoints";

/** recharts 대체 컴포넌트에 전달되는 props */
interface ChartStubProps {
    data?: unknown[];
    children?: ReactNode;
}

// recharts 는 jsdom 에서 SVG 를 그릴 수 없으므로 차트 종류와 데이터만 노출하는 대체 컴포넌트로 교체
vi.mock("recharts", () => ({
    ResponsiveContainer: ({ children }: { children?: ReactNode }) => (
        <div data-testid="responsive-container">{children}</div>
    ),
    BarChart: ({ data, children }: ChartStubProps) => (
        <div data-testid="bar-chart" data-points={JSON.stringify(data)}>
            {children}
        </div>
    ),
    LineChart: ({ data, children }: ChartStubProps) => (
        <div data-testid="line-chart" data-points={JSON.stringify(data)}>
            {children}
        </div>
    ),
    Bar: () => null,
    Line: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    CartesianGrid: () => null,
}));

const ISO_TIME = "2026-03-01T09:30:00+09:00";

/**
 * ChatPanel 테스트용 props 를 만듭니다.
 * @param overrides 기본값을 덮어쓸 props
 * @returns ChatPanel props
 */
function createProps(overrides: Partial<Parameters<typeof ChatPanel>[0]> = {}) {
    return {
        currentChat: undefined as ChatSession | undefined,
        companyName: "테스트 공장",
        isSending: false,
        isWaitingReply: false,
        isLoadingMessages: false,
        resetKey: 0,
        onSend: vi.fn(),
        onOpenFilePicker: vi.fn(),
        ...overrides,
    };
}

/**
 * 메시지 목록을 가진 대화방을 만듭니다.
 * @param messages 대화방 메시지
 * @returns 대화방 객체
 */
function createChat(messages: Message[]): ChatSession {
    return { id: "chat-1", title: "테스트 대화", messages, isLoaded: true };
}

const INPUT_PLACEHOLDER = "무엇이든 물어보세요...";

describe("ChatPanel", () => {
    describe("빈 대화 상태", () => {
        it("회사명과 빠른 질문 버튼 3개를 보여주는가?", () => {
            render(<ChatPanel {...createProps()} />);

            expect(
                screen.getByRole("heading", { name: "테스트 공장" }),
            ).toBeDefined();
            expect(
                screen.getByRole("button", {
                    name: "오늘 A라인 설비 가동률과 불량률 요약해줘",
                }),
            ).toBeDefined();
            expect(
                screen.getByRole("button", {
                    name: "업로드된 품질 데이터에서 주요 이상 항목 알려줘",
                }),
            ).toBeDefined();
            expect(
                screen.getByRole("button", {
                    name: "사내 휴가·지각·결근 규정 핵심만 정리해줘",
                }),
            ).toBeDefined();
        });

        it("회사명이 없으면 기본 제목을 보여주는가?", () => {
            render(<ChatPanel {...createProps({ companyName: undefined })} />);

            expect(
                screen.getByRole("heading", { name: "한국제조 스마트팩토리" }),
            ).toBeDefined();
        });

        it("빠른 질문 버튼을 누르면 해당 질문으로 onSend 를 호출하는가?", () => {
            const props = createProps();
            render(<ChatPanel {...props} />);

            fireEvent.click(
                screen.getByRole("button", {
                    name: "사내 휴가·지각·결근 규정 핵심만 정리해줘",
                }),
            );

            expect(props.onSend).toHaveBeenCalledWith(
                "사내 휴가·지각·결근 규정 핵심만 정리해줘",
            );
        });

        it("전송 중에는 빠른 질문 버튼이 비활성화되는가?", () => {
            render(<ChatPanel {...createProps({ isSending: true })} />);

            const button = screen.getByRole("button", {
                name: "오늘 A라인 설비 가동률과 불량률 요약해줘",
            });
            expect((button as HTMLButtonElement).disabled).toBe(true);
        });
    });

    describe("메시지 목록", () => {
        it("사용자와 AI 메시지를 모두 보여주는가?", () => {
            const chat = createChat([
                {
                    id: "m1",
                    text: "설비 상태 알려줘",
                    sender: "user",
                    timestamp: ISO_TIME,
                },
                {
                    id: "m2",
                    text: "모든 설비가 정상입니다.",
                    sender: "bot",
                    timestamp: ISO_TIME,
                },
            ]);
            render(<ChatPanel {...createProps({ currentChat: chat })} />);

            expect(screen.getByText("설비 상태 알려줘")).toBeDefined();
            expect(screen.getByText("모든 설비가 정상입니다.")).toBeDefined();
            expect(
                screen.queryByRole("heading", { name: "테스트 공장" }),
            ).toBeNull();
        });

        it("메시지를 불러오는 중이고 목록이 비어 있으면 로딩 문구를 보여주는가?", () => {
            render(
                <ChatPanel
                    {...createProps({
                        currentChat: createChat([]),
                        isLoadingMessages: true,
                    })}
                />,
            );

            expect(
                screen.getByText("대화 내역을 불러오는 중..."),
            ).toBeDefined();
        });

        it("메시지가 있으면 로딩 문구를 보여주지 않는가?", () => {
            const chat = createChat([
                {
                    id: "m1",
                    text: "이전 질문",
                    sender: "user",
                    timestamp: ISO_TIME,
                },
            ]);
            render(
                <ChatPanel
                    {...createProps({
                        currentChat: chat,
                        isLoadingMessages: true,
                    })}
                />,
            );

            expect(screen.queryByText("대화 내역을 불러오는 중...")).toBeNull();
        });
    });

    describe("GraphData 차트", () => {
        it("type 이 bar 인 GraphData 태그는 막대 차트로 그리고 태그를 제거하는가?", () => {
            const text =
                '요약입니다.<GraphData type="bar">{"x":["A","B"],"y":[10,20]}</GraphData>';
            const chat = createChat([
                { id: "m1", text, sender: "bot", timestamp: ISO_TIME },
            ]);
            render(<ChatPanel {...createProps({ currentChat: chat })} />);

            const bar = screen.getByTestId("bar-chart");
            expect(JSON.parse(bar.getAttribute("data-points") ?? "[]")).toEqual(
                [
                    { x: "A", y: 10 },
                    { x: "B", y: 20 },
                ],
            );
            expect(screen.queryByTestId("line-chart")).toBeNull();
            expect(screen.getByText("요약입니다.")).toBeDefined();
        });

        it("type 이 line 인 GraphData 태그는 꺾은선 차트로 그리는가?", () => {
            const text =
                '추이입니다.<GraphData type="line">{"x":["1월","2월"],"y":[5,7]}</GraphData>';
            const chat = createChat([
                { id: "m1", text, sender: "bot", timestamp: ISO_TIME },
            ]);
            render(<ChatPanel {...createProps({ currentChat: chat })} />);

            expect(screen.getByTestId("line-chart")).toBeDefined();
            expect(screen.queryByTestId("bar-chart")).toBeNull();
        });

        it("type 속성이 없으면 막대 차트로 그리는가?", () => {
            const text = '<GraphData>{"x":["A"],"y":[1]}</GraphData>';
            const chat = createChat([
                { id: "m1", text, sender: "bot", timestamp: ISO_TIME },
            ]);
            render(<ChatPanel {...createProps({ currentChat: chat })} />);

            expect(screen.getByTestId("bar-chart")).toBeDefined();
        });

        it("사용자 메시지에 포함된 GraphData 태그는 차트로 변환하지 않는가?", () => {
            const text =
                '<GraphData type="bar">{"x":["A"],"y":[1]}</GraphData>';
            const chat = createChat([
                { id: "m1", text, sender: "user", timestamp: ISO_TIME },
            ]);
            render(<ChatPanel {...createProps({ currentChat: chat })} />);

            expect(screen.queryByTestId("bar-chart")).toBeNull();
            expect(screen.getByText(text)).toBeDefined();
        });

        it("메시지에 chartData 가 있으면 텍스트에 태그가 없어도 차트를 그리는가?", () => {
            const chat = createChat([
                {
                    id: "m1",
                    text: "차트 데이터입니다.",
                    sender: "bot",
                    timestamp: ISO_TIME,
                    chartData: [{ x: "X", y: 3 }],
                },
            ]);
            render(<ChatPanel {...createProps({ currentChat: chat })} />);

            const bar = screen.getByTestId("bar-chart");
            expect(JSON.parse(bar.getAttribute("data-points") ?? "[]")).toEqual(
                [{ x: "X", y: 3 }],
            );
        });
    });

    describe("응답 대기 표시", () => {
        it("응답을 기다리는 중이면 타이핑 표시를 보여주는가?", () => {
            render(
                <ChatPanel
                    {...createProps({
                        currentChat: createChat([]),
                        isWaitingReply: true,
                    })}
                />,
            );

            expect(screen.getByText("답변을 생성하는 중...")).toBeDefined();
        });

        it("응답을 기다리는 중이 아니면 타이핑 표시를 보여주지 않는가?", () => {
            render(
                <ChatPanel {...createProps({ currentChat: createChat([]) })} />,
            );

            expect(screen.queryByText("답변을 생성하는 중...")).toBeNull();
        });
    });

    describe("입력과 전송", () => {
        it("입력이 비어 있거나 공백뿐이면 전송 버튼이 비활성화되는가?", () => {
            render(<ChatPanel {...createProps()} />);
            const textarea = screen.getByPlaceholderText(INPUT_PLACEHOLDER);
            const submit = screen.getByTitle("질문 전송") as HTMLButtonElement;

            expect(submit.disabled).toBe(true);

            fireEvent.change(textarea, { target: { value: "   " } });
            expect(submit.disabled).toBe(true);

            fireEvent.change(textarea, { target: { value: "질문" } });
            expect(submit.disabled).toBe(false);
        });

        it("Enter 를 누르면 앞뒤 공백을 제거한 텍스트로 onSend 를 호출하고 입력을 비우는가?", () => {
            const props = createProps();
            render(<ChatPanel {...props} />);
            const textarea = screen.getByPlaceholderText(
                INPUT_PLACEHOLDER,
            ) as HTMLTextAreaElement;

            fireEvent.change(textarea, { target: { value: "  설비 현황  " } });
            fireEvent.keyDown(textarea, { key: "Enter" });

            expect(props.onSend).toHaveBeenCalledWith("설비 현황");
            expect(textarea.value).toBe("");
        });

        it("Shift+Enter 는 줄바꿈으로 두고 전송하지 않는가?", () => {
            const props = createProps();
            render(<ChatPanel {...props} />);
            const textarea = screen.getByPlaceholderText(INPUT_PLACEHOLDER);

            fireEvent.change(textarea, { target: { value: "첫 줄" } });
            fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });

            expect(props.onSend).not.toHaveBeenCalled();
        });

        it("한글 조합 중(isComposing)의 Enter 는 전송하지 않는가?", () => {
            const props = createProps();
            render(<ChatPanel {...props} />);
            const textarea = screen.getByPlaceholderText(INPUT_PLACEHOLDER);

            fireEvent.change(textarea, { target: { value: "한글 조합" } });
            fireEvent.keyDown(textarea, { key: "Enter", isComposing: true });

            expect(props.onSend).not.toHaveBeenCalled();
        });

        it("전송 중에는 Enter 를 눌러도 onSend 를 호출하지 않는가?", () => {
            const props = createProps({ isSending: true });
            render(<ChatPanel {...props} />);
            const textarea = screen.getByPlaceholderText(INPUT_PLACEHOLDER);

            fireEvent.change(textarea, { target: { value: "중복 질문" } });
            fireEvent.keyDown(textarea, { key: "Enter" });

            expect(props.onSend).not.toHaveBeenCalled();
        });

        it("전송 버튼을 누르면 onSend 를 호출하는가?", () => {
            const props = createProps();
            render(<ChatPanel {...props} />);

            fireEvent.change(screen.getByPlaceholderText(INPUT_PLACEHOLDER), {
                target: { value: "버튼 전송" },
            });
            fireEvent.click(screen.getByTitle("질문 전송"));

            expect(props.onSend).toHaveBeenCalledWith("버튼 전송");
        });

        it("첨부 버튼을 누르면 onOpenFilePicker 를 호출하는가?", () => {
            const props = createProps();
            render(<ChatPanel {...props} />);

            fireEvent.click(
                screen.getByTitle(
                    "문서 업로드 (.pdf, .docx, .xlsx, .pptx, .csv)",
                ),
            );

            expect(props.onOpenFilePicker).toHaveBeenCalledTimes(1);
        });

        it("resetKey 가 바뀌면 입력창을 비우는가?", () => {
            const props = createProps({ resetKey: 1 });
            const { rerender } = render(<ChatPanel {...props} />);
            const textarea = screen.getByPlaceholderText(
                INPUT_PLACEHOLDER,
            ) as HTMLTextAreaElement;

            fireEvent.change(textarea, { target: { value: "입력 중인 내용" } });
            rerender(<ChatPanel {...props} resetKey={2} />);

            expect(textarea.value).toBe("");
        });
    });

    describe("자동 스크롤", () => {
        it("메시지 개수가 늘어나면 마지막 위치로 스크롤하는가?", () => {
            const scrollSpy = vi
                .spyOn(Element.prototype, "scrollIntoView")
                .mockImplementation(() => {});
            const props = createProps({
                currentChat: createChat([
                    {
                        id: "m1",
                        text: "첫 메시지",
                        sender: "user",
                        timestamp: ISO_TIME,
                    },
                ]),
            });
            const { rerender } = render(<ChatPanel {...props} />);
            scrollSpy.mockClear();

            rerender(
                <ChatPanel
                    {...props}
                    currentChat={createChat([
                        {
                            id: "m1",
                            text: "첫 메시지",
                            sender: "user",
                            timestamp: ISO_TIME,
                        },
                        {
                            id: "m2",
                            text: "답변",
                            sender: "bot",
                            timestamp: ISO_TIME,
                        },
                    ])}
                />,
            );

            expect(scrollSpy).toHaveBeenCalledWith({
                behavior: "smooth",
                block: "end",
            });
        });
    });

    describe("메시지 시각 표시", () => {
        it("유효한 ISO 시각은 로케일에 맞춘 표시 형식으로 보여주는가?", () => {
            const chat = createChat([
                {
                    id: "m1",
                    text: "시각 확인",
                    sender: "bot",
                    timestamp: ISO_TIME,
                },
            ]);
            render(<ChatPanel {...createProps({ currentChat: chat })} />);

            expect(screen.getByText(formatTime(ISO_TIME))).toBeDefined();
        });

        it("형식이 잘못된 이전 값은 원본 문자열을 그대로 보여주는가?", () => {
            const chat = createChat([
                {
                    id: "m1",
                    text: "이전 형식",
                    sender: "bot",
                    timestamp: "오전 9시 30분",
                },
            ]);
            render(<ChatPanel {...createProps({ currentChat: chat })} />);

            expect(screen.getByText("오전 9시 30분")).toBeDefined();
        });

        it("서버 렌더링 결과에는 시각을 포함하지 않는가?", () => {
            const chat = createChat([
                {
                    id: "m1",
                    text: "서버 렌더링",
                    sender: "bot",
                    timestamp: ISO_TIME,
                },
            ]);
            const html = renderToString(
                <ChatPanel {...createProps({ currentChat: chat })} />,
            );

            expect(html).toContain("서버 렌더링");
            expect(html).not.toContain(formatTime(ISO_TIME));
        });
    });
});
