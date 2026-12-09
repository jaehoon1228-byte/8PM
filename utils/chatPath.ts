/**
 * 경로가 `/chat/<id>` 형태이면 디코딩한 채팅방 ID를 반환하고, 아니면 null을 반환합니다.
 * @param pathname 현재 경로 (예: `/chat/abc`)
 * @returns 채팅방 ID 또는 null
 */
export function getChatIdFromPathname(pathname: string): string | null {
    const match = /^\/chat\/([^/]+)$/.exec(pathname);
    return match ? decodeURIComponent(match[1]) : null;
}
