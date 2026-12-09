/**
 * 경로가 `/chat/<id>` 형태이면 디코딩한 채팅방 ID를 반환하고, 아니면 null을 반환합니다.
 * 디코딩에 실패하면 원문 세그먼트를 반환합니다.
 * @param pathname 현재 경로 (예: `/chat/abc`)
 * @returns 채팅방 ID 또는 null
 */
export function getChatIdFromPathname(pathname: string): string | null {
    const match = /^\/chat\/([^/]+)$/.exec(pathname);
    if (!match) return null;
    try {
        return decodeURIComponent(match[1]);
    } catch {
        // 잘못된 퍼센트 인코딩이면 원문 세그먼트를 그대로 사용
        return match[1];
    }
}
