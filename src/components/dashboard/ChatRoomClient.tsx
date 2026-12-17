"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import ChatPanel from "@/components/dashboard/ChatPanel";
import { useDashboardShell } from "@/components/dashboard/DashboardShellContext";
import type { ChatSession, Message } from "@/types/dashboard";
import { getChatIdFromPathname } from "@/utils/chatPath";
import { askToLlm, createChatSession } from "@/utils/dashboardApi";
import { getPreferences, notifyChatResponseReady } from "@/utils/preferences";
import { useChatRuntimeStore } from "@/utils/store/chatRuntimeStore";
import { nowMs, parseOptionalDateTime } from "@/utils/time";

interface ChatRoomClientProps {
    /** URL PathVariable의 채팅방 UUID (새 채팅 화면 `/`에서는 생략) */
    chatId?: string;
    /** 서버(SSR)에서 현재 `chatId`에 대해서만 조회한 대화 내역 */
    initialMessages?: Message[];
}

/** 서버와 브라우저 사이의 시계 오차를 허용하는 범위 (60초, 밀리초 단위) */
const CLOCK_SKEW_TOLERANCE_MS = 60_000;

/** 대화방 제목 최대 길이 (백엔드 제한, Java String.length() 기준 UTF-16 코드 단위 수) */
const MAX_SESSION_TITLE_LENGTH = 50;

/**
 * 첫 질문을 대화방 제목 길이 제한(`MAX_SESSION_TITLE_LENGTH`) 안으로 잘라 반환합니다.
 * 코드 포인트 단위로 이어 붙이므로 서로게이트 쌍(이모지)이 중간에서 잘리지 않습니다.
 * @param text 첫 질문 문장
 * @returns 제목으로 사용할 문자열
 */
function toSessionTitle(text: string): string {
    let title = "";
    for (const ch of text) {
        if (title.length + ch.length > MAX_SESSION_TITLE_LENGTH) break;
        title += ch;
    }
    return title;
}

/**
 * 런타임 사용자 메시지 중 서버 대화 내역(base)에 이미 저장된 사본에 해당하는 메시지 id 집합을 구합니다.
 * 서버 메시지 하나는 런타임 메시지 하나만 상쇄하며(1:1 매칭), 텍스트가 같고 서버 메시지 시각이 런타임 메시지 시각보다 60초 이상 이르지 않은 경우에만 사본으로 봅니다.
 * 어느 한쪽의 시각을 해석할 수 없으면 시각 조건 없이 텍스트만 비교합니다.
 * @param baseMessages 서버에서 조회한 대화 내역
 * @param runtimeMessages 클라이언트 런타임에 추가된 메시지 (전송 순서대로 정렬)
 * @returns 화면에서 제외해야 할 런타임 사용자 메시지 id 집합
 */
function findPersistedUserMessageIds(
    baseMessages: Message[],
    runtimeMessages: Message[],
): Set<string> {
    const unmatchedBase = baseMessages.filter((m) => m.sender === "user");
    const duplicatedIds = new Set<string>();

    for (const runtimeMsg of runtimeMessages) {
        if (!runtimeMsg.id.startsWith("user-")) continue;
        const runtimeTime = parseOptionalDateTime(
            runtimeMsg.timestamp,
        )?.epochMilliseconds;

        const matchIndex = unmatchedBase.findIndex((baseMsg) => {
            if (baseMsg.text !== runtimeMsg.text) return false;
            const baseTime = parseOptionalDateTime(
                baseMsg.timestamp,
            )?.epochMilliseconds;
            if (runtimeTime === undefined || baseTime === undefined)
                return true;
            return baseTime >= runtimeTime - CLOCK_SKEW_TOLERANCE_MS;
        });
        if (matchIndex === -1) continue;

        unmatchedBase.splice(matchIndex, 1);
        duplicatedIds.add(runtimeMsg.id);
    }
    return duplicatedIds;
}

/**
 * 현재 경로(`/` 또는 `/chat/[chatId]`)에 해당하는 단일 채팅방의 메시지와 질의 전송을 담당합니다.
 * 다른 채팅방의 대화 내역은 메모리에 유지하지 않고, 경로 전환 시 현재 `chatId` 데이터만 표시합니다.
 */
export default function ChatRoomClient({
    chatId,
    initialMessages,
}: ChatRoomClientProps) {
    const pathname = usePathname();
    const router = useRouter();
    const {
        companyName,
        newChatResetKey,
        openFilePicker,
        addSessionToSidebar,
        getSessionTitle,
        isSettingsOpenRef,
        handleApiError,
    } = useDashboardShell();

    const [tempChatId, setTempChatId] = useState<string | null>(null);
    const effectiveChatId = chatId ?? tempChatId;

    // 채팅방 경로(`/chat/<id>`)에서 `/chat`으로 돌아온 전이에서만 임시 ID를 리셋
    // (전송 직후 replaceState 반영 전의 `/chat` 구간은 이전 값이 null이므로 무시됨)
    const pathChatId = getChatIdFromPathname(pathname);
    const [prevPathChatId, setPrevPathChatId] = useState<string | null>(
        pathChatId,
    );
    if (pathChatId !== prevPathChatId) {
        setPrevPathChatId(pathChatId);
        if (prevPathChatId !== null && pathChatId === null) {
            setTempChatId(null);
        }
    }

    const sendingChatId = useChatRuntimeStore((state) => state.sendingChatId);
    const roomRuntimeMessages = useChatRuntimeStore((state) =>
        effectiveChatId ? state.runtimeMessages[effectiveChatId] : undefined,
    );

    // 경로가 바뀌면 이전 채팅방의 완료된 런타임 메시지를 정리해 현재 chatId 데이터만 유지
    useEffect(() => {
        useChatRuntimeStore.getState().pruneInactiveRooms(chatId ?? null);
    }, [chatId]);

    // 뒤로가기/앞으로가기로 replaceState된 `/chat/<id>` 항목에 돌아온 경우,
    // 서버 렌더 라우트로 복원해 본문이 빈 새 채팅 화면으로 남지 않도록 진짜 이동
    useEffect(() => {
        if (pathChatId !== null && !chatId && pathChatId !== tempChatId) {
            router.replace(`/chat/${encodeURIComponent(pathChatId)}`);
        }
    }, [pathChatId, chatId, tempChatId, router]);

    const mergedMessages = useMemo(() => {
        const base = initialMessages ?? [];
        const runtime = roomRuntimeMessages ?? [];
        if (runtime.length === 0) return base;

        const baseIds = new Set(base.map((m) => m.id));
        const persistedIds = findPersistedUserMessageIds(base, runtime);
        const extra: Message[] = [];
        for (const msg of runtime) {
            if (baseIds.has(msg.id)) continue;
            if (persistedIds.has(msg.id)) continue;
            extra.push(msg);
        }
        return [...base, ...extra];
    }, [initialMessages, roomRuntimeMessages]);

    const currentChat: ChatSession | undefined = useMemo(() => {
        if (!effectiveChatId) return undefined;
        return {
            id: effectiveChatId,
            title: getSessionTitle(effectiveChatId) ?? "",
            messages: mergedMessages,
            isLoaded: true,
        };
    }, [effectiveChatId, getSessionTitle, mergedMessages]);

    const handleSend = useCallback(
        async (text: string) => {
            const store = useChatRuntimeStore.getState();
            if (store.sendingChatId !== null) return;

            const userMsg: Message = {
                id: `user-${nowMs()}`,
                text,
                sender: "user",
                timestamp: Temporal.Now.instant().toString(),
            };

            const isNewSession = !effectiveChatId;
            const localChatId = effectiveChatId ?? `temp-${nowMs()}`;

            if (isNewSession) {
                setTempChatId(localChatId);
            }
            store.startPendingSend(localChatId, userMsg);

            let targetSessionId = localChatId;
            let sessionTitle = text;
            let sessionCreated = !isNewSession;

            try {
                if (isNewSession) {
                    const title = toSessionTitle(text);
                    const created = await createChatSession(title);
                    targetSessionId = created.id;
                    sessionTitle = created.title || title;
                    sessionCreated = true;

                    const createdMeta: ChatSession = {
                        id: created.id,
                        title: sessionTitle,
                        messages: [],
                        isLoaded: false,
                    };
                    useChatRuntimeStore
                        .getState()
                        .promoteTempSession(localChatId, createdMeta);
                    addSessionToSidebar(createdMeta);
                    setTempChatId(created.id);
                    window.history.replaceState(
                        null,
                        "",
                        `/chat/${encodeURIComponent(created.id)}`,
                    );
                } else {
                    sessionTitle = getSessionTitle(localChatId) || text;
                }

                const answerMsg = await askToLlm(targetSessionId, text);
                useChatRuntimeStore
                    .getState()
                    .appendRuntimeMessage(targetSessionId, answerMsg);

                const prefs = getPreferences();
                const expectedPath = `/chat/${encodeURIComponent(targetSessionId)}`;
                const isAwayFromThisChat =
                    document.visibilityState === "hidden" ||
                    !document.hasFocus() ||
                    window.location.pathname !== expectedPath ||
                    isSettingsOpenRef.current;

                if (prefs.notifications && isAwayFromThisChat) {
                    notifyChatResponseReady(sessionTitle, answerMsg.text);
                    useChatRuntimeStore.getState().setReplyBanner({
                        sessionId: targetSessionId,
                        title: sessionTitle,
                        preview: answerMsg.text
                            .replace(/\s+/g, " ")
                            .slice(0, 75),
                    });
                }
            } catch (error) {
                const expired = await handleApiError(
                    error,
                    "메시지 전송에 실패했습니다.",
                    !sessionCreated,
                );
                if (!sessionCreated) {
                    useChatRuntimeStore
                        .getState()
                        .rollbackPendingSend(localChatId);
                    setTempChatId(null);
                } else if (!expired) {
                    const errorMsg: Message = {
                        id: `err-${nowMs()}`,
                        text: "답변을 받지 못했습니다. 잠시 후 다시 시도해주세요.",
                        sender: "bot",
                        timestamp: Temporal.Now.instant().toString(),
                    };
                    useChatRuntimeStore
                        .getState()
                        .appendRuntimeMessage(targetSessionId, errorMsg);
                }
            } finally {
                useChatRuntimeStore.getState().finishPendingSend();
            }
        },
        [
            effectiveChatId,
            addSessionToSidebar,
            getSessionTitle,
            isSettingsOpenRef,
            handleApiError,
        ],
    );

    return (
        <ChatPanel
            currentChat={currentChat}
            companyName={companyName}
            isSending={sendingChatId !== null}
            isWaitingReply={
                sendingChatId !== null && sendingChatId === effectiveChatId
            }
            isLoadingMessages={false}
            resetKey={newChatResetKey}
            onSend={handleSend}
            onOpenFilePicker={openFilePicker}
        />
    );
}
