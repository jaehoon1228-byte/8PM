"use client";

// [렌더링 전략] CSR
//  - 입력창(타이핑)·전송·자동 높이 조절 등 브라우저 이벤트에 전적으로 의존하는 영역
//  - 입력값(input) 상태를 이 컴포넌트 내부에 두어, 타이핑할 때 사이드바/파일 목록까지
//    다시 렌더링되지 않도록 렌더링 범위를 최소화

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bot, Paperclip, Send, User } from "lucide-react";
import type { ChartDataPoint, ChatSession } from "@/types/dashboard";
import { formatTime } from "@/utils/endpoints";
import { getYAxisScale, parseGraphDataFromText } from "@/utils/parseGraphData";
import { parseOptionalDateTime } from "@/utils/time";
import {
    BarChart,
    Bar,
    LineChart,
    Line,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
    CartesianGrid,
} from "recharts";

interface ChatPanelProps {
    currentChat: ChatSession | undefined;
    companyName: string | undefined;
    /** 메시지 전송(응답 대기) 중 여부 → 중복 전송 차단 */
    isSending: boolean;
    /** 현재 보고 있는 채팅방이 응답을 기다리는 중인지 → 타이핑 표시 */
    isWaitingReply: boolean;
    isLoadingMessages: boolean;
    /** 값이 바뀌면 입력창을 비웁니다. (새 채팅 클릭 시) */
    resetKey: number;
    onSend: (text: string) => void;
    onOpenFilePicker: () => void;
}

const QUICK_PROMPTS = [
    "오늘 A라인 설비 가동률과 불량률 요약해줘",
    "업로드된 품질 데이터에서 주요 이상 항목 알려줘",
    "사내 휴가·지각·결근 규정 핵심만 정리해줘",
];

/**
 * 클라이언트에서 하이드레이션이 끝났는지 반환합니다.
 * SSR 및 하이드레이션 중에는 false 를, 이후에는 true 를 반환하여 서버와 클라이언트의 렌더링 결과 불일치(hydration mismatch)를 피합니다.
 * @returns 하이드레이션 이후이면 true, SSR 및 하이드레이션 중이면 false
 */
function useIsHydrated(): boolean {
    return useSyncExternalStore(
        () => () => {},
        () => true,
        () => false,
    );
}

/**
 * 메시지 시각 문자열을 화면 표시용 시각(HH:mm)으로 변환합니다.
 * 형식이 잘못되었거나 이전 형식의 값이면 원본 문자열을 그대로 반환합니다.
 * @param value 메시지 시각 (ISO 8601 문자열)
 * @returns 표시용 시각 문자열
 */
function formatMessageTime(value: string): string {
    if (!value) return "";
    if (parseOptionalDateTime(value) === undefined) return value;
    return formatTime(value);
}

export default function ChatPanel({
    currentChat,
    companyName,
    isSending,
    isWaitingReply,
    isLoadingMessages,
    resetKey,
    onSend,
    onOpenFilePicker,
}: ChatPanelProps) {
    const [input, setInput] = useState("");
    const [prevResetKey, setPrevResetKey] = useState(resetKey);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const bottomRef = useRef<HTMLDivElement>(null);
    const isHydrated = useIsHydrated();

    if (resetKey !== prevResetKey) {
        setPrevResetKey(resetKey);
        setInput("");
    }

    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = "auto";
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
        }
    }, [input]);

    const messageCount = currentChat?.messages.length ?? 0;
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, [messageCount, isWaitingReply]);

    const handleSubmit = (e?: React.SubmitEvent) => {
        if (e) e.preventDefault();
        if (!input.trim() || isSending) return;

        onSend(input.trim());

        setInput("");
        if (textareaRef.current) {
            textareaRef.current.style.height = "auto";
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter" && !e.shiftKey) {
            if (e.nativeEvent.isComposing) return;
            e.preventDefault();
            handleSubmit();
        }
    };

    return (
        <main className="flex-1 bg-white/90 dark:bg-slate-900/90 rounded-3xl p-6 sm:p-8 flex flex-col justify-between relative shadow-lg shadow-slate-900/5 border border-slate-200/80 dark:border-slate-800 overflow-hidden transition-colors">
            {!currentChat ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
                    {/* <span className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400 mb-2">
                        MES AI Smart Factory Assistant
                    </span> */}
                    <h1 className="text-slate-900 dark:text-white text-3xl sm:text-4xl font-extrabold tracking-tight mb-3">
                        {companyName ?? "한국제조 스마트팩토리"}
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm max-w-md mb-8 leading-relaxed">
                        {/* 공정 실적, 설비 가동률(OEE), 품질 불량 데이터 및 사내
                        문서를 기반으로 AI가 실시간 분석 답변을 제공합니다. */}
                        무엇이든 물어보세요. 자료를 기반으로 답변을 제공해
                        드립니다.
                    </p>

                    <div className="flex flex-wrap items-center justify-center gap-2 max-w-xl">
                        {QUICK_PROMPTS.map((prompt) => (
                            <button
                                key={prompt}
                                type="button"
                                onClick={() => onSend(prompt)}
                                disabled={isSending}
                                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800/80 dark:hover:bg-indigo-500/15 text-slate-700 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300 border border-slate-200/70 dark:border-slate-700/70 transition cursor-pointer"
                            >
                                {prompt}
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="flex-1 overflow-y-auto px-2 sm:px-4 py-2 space-y-5 mb-4 custom-scrollbar">
                    {isLoadingMessages && currentChat.messages.length === 0 && (
                        <div className="flex items-center justify-center py-10">
                            <p className="text-slate-400 dark:text-slate-500 text-sm animate-pulse">
                                대화 내역을 불러오는 중...
                            </p>
                        </div>
                    )}
                    {currentChat.messages.map((msg) => {
                        const isUser = msg.sender === "user";
                        const parsed = !isUser
                            ? parseGraphDataFromText(msg.text)
                            : {
                                  cleanText: msg.text,
                                  chartData: [] as ChartDataPoint[],
                              };
                        const resolvedChartData =
                            msg.chartData && msg.chartData.length > 0
                                ? msg.chartData
                                : parsed.chartData;
                        const resolvedChartType = parsed.chartType;
                        const displayText =
                            !isUser && parsed.chartData.length > 0
                                ? parsed.cleanText
                                : msg.text;
                        const yAxisScale = getYAxisScale(resolvedChartData);

                        return (
                            <div
                                key={msg.id}
                                className={`flex items-start gap-3 ${
                                    isUser ? "flex-row-reverse" : "flex-row"
                                }`}
                            >
                                <div
                                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                                        isUser
                                            ? "bg-indigo-600 text-white"
                                            : "bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-700"
                                    }`}
                                >
                                    {isUser ? (
                                        <User className="w-4 h-4" />
                                    ) : (
                                        <Bot className="w-4 h-4" />
                                    )}
                                </div>

                                <div
                                    className={`flex flex-col max-w-xl ${
                                        isUser ? "items-end" : "items-start"
                                    }`}
                                >
                                    <div
                                        className={`px-4 py-3 rounded-2xl text-[14px] leading-relaxed whitespace-pre-wrap wrap-break-word ${
                                            isUser
                                                ? "bg-linear-to-br from-indigo-600 to-violet-600 text-white rounded-tr-xs shadow-md shadow-indigo-500/15"
                                                : "bg-slate-100/90 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 rounded-tl-xs border border-slate-200/70 dark:border-slate-700/70"
                                        }`}
                                    >
                                        {displayText}

                                        {resolvedChartData.length > 0 && (
                                            <div className="mt-4 w-full h-60 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                                                <ResponsiveContainer
                                                    width="100%"
                                                    height="100%"
                                                >
                                                    {resolvedChartType ===
                                                    "line" ? (
                                                        <LineChart
                                                            data={
                                                                resolvedChartData
                                                            }
                                                            margin={{
                                                                top: 5,
                                                                right: 12,
                                                                left: -10,
                                                                bottom: 0,
                                                            }}
                                                        >
                                                            <CartesianGrid
                                                                strokeDasharray="3 3"
                                                                vertical={false}
                                                                opacity={0.3}
                                                            />
                                                            <XAxis
                                                                dataKey="x"
                                                                tick={{
                                                                    fontSize: 11,
                                                                }}
                                                            />
                                                            <YAxis
                                                                tick={{
                                                                    fontSize: 11,
                                                                }}
                                                                width={55}
                                                                domain={
                                                                    yAxisScale.domain
                                                                }
                                                                ticks={
                                                                    yAxisScale.ticks
                                                                }
                                                            />
                                                            <Tooltip
                                                                contentStyle={{
                                                                    backgroundColor:
                                                                        "#1f2937",
                                                                    color: "#fff",
                                                                    borderRadius:
                                                                        "8px",
                                                                    fontSize:
                                                                        "12px",
                                                                }}
                                                            />
                                                            <Line
                                                                type="monotone"
                                                                dataKey="y"
                                                                stroke="#6366f1"
                                                                strokeWidth={
                                                                    2.5
                                                                }
                                                                dot={{ r: 3 }}
                                                                activeDot={{
                                                                    r: 5,
                                                                }}
                                                            />
                                                        </LineChart>
                                                    ) : (
                                                        <BarChart
                                                            data={
                                                                resolvedChartData
                                                            }
                                                            margin={{
                                                                top: 5,
                                                                right: 10,
                                                                left: -20,
                                                                bottom: 0,
                                                            }}
                                                        >
                                                            <CartesianGrid
                                                                strokeDasharray="3 3"
                                                                vertical={false}
                                                                opacity={0.3}
                                                            />
                                                            <XAxis
                                                                dataKey="x"
                                                                tick={{
                                                                    fontSize: 11,
                                                                }}
                                                            />
                                                            <YAxis
                                                                tick={{
                                                                    fontSize: 11,
                                                                }}
                                                                width={55}
                                                                domain={
                                                                    yAxisScale.domain
                                                                }
                                                                ticks={
                                                                    yAxisScale.ticks
                                                                }
                                                            />
                                                            <Tooltip
                                                                contentStyle={{
                                                                    backgroundColor:
                                                                        "#1f2937",
                                                                    color: "#fff",
                                                                    borderRadius:
                                                                        "8px",
                                                                    fontSize:
                                                                        "12px",
                                                                }}
                                                            />
                                                            <Bar
                                                                dataKey="y"
                                                                fill="#6366f1"
                                                                radius={[
                                                                    4, 4, 0, 0,
                                                                ]}
                                                            />
                                                        </BarChart>
                                                    )}
                                                </ResponsiveContainer>
                                            </div>
                                        )}
                                    </div>
                                    <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 px-1">
                                        {isHydrated
                                            ? formatMessageTime(msg.timestamp)
                                            : ""}
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                    {isWaitingReply && (
                        <div className="flex items-start gap-3">
                            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                <Bot className="w-4 h-4" />
                            </div>
                            <div className="max-w-md px-4 py-3 rounded-2xl rounded-tl-xs text-sm bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-slate-700/70 animate-pulse">
                                답변을 생성하는 중...
                            </div>
                        </div>
                    )}
                    <div ref={bottomRef} />
                </div>
            )}

            <form
                onSubmit={handleSubmit}
                className="w-full max-w-2xl relative flex items-end mx-auto gap-2.5 pt-2"
            >
                <button
                    type="button"
                    onClick={onOpenFilePicker}
                    className="p-3.5 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-2xl transition-colors border border-slate-200/80 dark:border-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                    title="문서 업로드 (.pdf, .docx, .xlsx, .pptx, .csv)"
                >
                    <Paperclip className="w-5 h-5" />
                </button>
                <div className="flex-1 min-w-0 flex items-end bg-slate-100/90 dark:bg-slate-800/90 rounded-2xl border border-slate-200/90 dark:border-slate-700 has-[textarea:focus]:border-indigo-500 dark:has-[textarea:focus]:border-indigo-400 has-[textarea:focus]:bg-white dark:has-[textarea:focus]:bg-slate-800 has-[textarea:focus]:ring-3 has-[textarea:focus]:ring-indigo-500/15 transition-all">
                    <textarea
                        ref={textareaRef}
                        rows={1}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="무엇이든 물어보세요..."
                        className="flex-1 min-w-0 bg-transparent text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 py-3.5 pl-5 pr-2 text-sm font-medium outline-none resize-none overflow-y-auto max-h-40 custom-scrollbar"
                    />
                    <button
                        type="submit"
                        disabled={isSending || !input.trim()}
                        className="shrink-0 mb-2 mr-2.5 ml-1.5 p-2 bg-indigo-600 hover:bg-indigo-500 text-white transition-all rounded-xl cursor-pointer flex items-center justify-center disabled:opacity-35 disabled:cursor-not-allowed shadow-sm"
                        title="질문 전송"
                    >
                        <Send className="w-4 h-4" />
                    </button>
                </div>
            </form>
        </main>
    );
}
