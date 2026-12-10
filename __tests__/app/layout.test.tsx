import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";
import RootLayout, { metadata } from "@/app/layout";

vi.mock("@/utils/getReactDevtoolsRegisterScript", () => ({
    getReactDevtoolsRegisterScript: vi.fn(
        () => "window.__REACT_DEVTOOLS__ = true;",
    ),
}));

/**
 * 엘리먼트 트리에서 조건을 만족하는 엘리먼트를 모두 찾습니다 (깊이 우선).
 * @param node 탐색을 시작할 노드
 * @param predicate 조건 함수
 * @returns 조건을 만족하는 엘리먼트 목록
 */
function findElements(
    node: ReactNode,
    predicate: (el: ReactElement<Record<string, unknown>>) => boolean,
): ReactElement<Record<string, unknown>>[] {
    if (Array.isArray(node)) {
        return node.flatMap((child) => findElements(child, predicate));
    }
    if (!node || typeof node !== "object" || !("props" in node)) {
        return [];
    }
    const element = node as ReactElement<Record<string, unknown>>;
    const found = predicate(element) ? [element] : [];
    return [
        ...found,
        ...findElements(element.props.children as ReactNode, predicate),
    ];
}

/**
 * 루트 레이아웃을 호출해 반환된 `<html>` 엘리먼트를 가져옵니다.
 * @returns `<html>` 엘리먼트
 */
function renderLayout(): ReactElement<Record<string, unknown>> {
    return RootLayout({ children: <main>페이지 본문</main> }) as ReactElement<
        Record<string, unknown>
    >;
}

describe("app/layout.tsx", () => {
    beforeEach(() => {
        vi.unstubAllEnvs();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("메타데이터 제목과 설명을 정의하는가?", () => {
        expect(metadata.title).toBe("MES AI ChatBot");
        expect(metadata.description).toContain("제조실행시스템(MES)");
    });

    it("lang 이 ko 인 html 루트를 반환하는가?", () => {
        const html = renderLayout();

        expect(html.type).toBe("html");
        expect(html.props.lang).toBe("ko");
        expect(html.props.suppressHydrationWarning).toBe(true);
    });

    it("children 을 body 안에 렌더링하는가?", () => {
        const html = renderLayout();
        const bodies = findElements(html, (el) => el.type === "body");

        expect(bodies).toHaveLength(1);
        const main = findElements(bodies[0], (el) => el.type === "main");
        expect(main).toHaveLength(1);
    });

    it("테마 복원용 인라인 스크립트를 head 에 포함하는가?", () => {
        const html = renderLayout();
        const scripts = findElements(html, (el) => el.type === "script");
        const themeScript = scripts.find((el) =>
            String(
                (el.props.dangerouslySetInnerHTML as { __html: string }).__html,
            ).includes("mes-preferences"),
        );

        expect(themeScript).toBeTruthy();
        expect(
            String(
                (
                    themeScript?.props.dangerouslySetInnerHTML as {
                        __html: string;
                    }
                ).__html,
            ),
        ).toContain('classList.add("dark")');
    });

    it("Pretendard 폰트 스타일시트 링크를 포함하는가?", () => {
        const html = renderLayout();
        const links = findElements(html, (el) => el.type === "link");

        expect(
            links.some((el) => String(el.props.href).includes("pretendard")),
        ).toBe(true);
    });

    it("개발 환경에서는 React DevTools 등록 스크립트를 포함하는가?", () => {
        vi.stubEnv("NODE_ENV", "development");

        const html = renderLayout();
        const scripts = findElements(html, (el) => el.type === "script");

        expect(
            scripts.some(
                (el) =>
                    (
                        el.props.dangerouslySetInnerHTML as
                            { __html: string } | undefined
                    )?.__html === "window.__REACT_DEVTOOLS__ = true;",
            ),
        ).toBe(true);
    });

    it("운영 환경에서는 React DevTools 등록 스크립트를 포함하지 않는가?", () => {
        vi.stubEnv("NODE_ENV", "production");

        const html = renderLayout();
        const scripts = findElements(html, (el) => el.type === "script");

        expect(
            scripts.some(
                (el) =>
                    (
                        el.props.dangerouslySetInnerHTML as
                            { __html: string } | undefined
                    )?.__html === "window.__REACT_DEVTOOLS__ = true;",
            ),
        ).toBe(false);
    });
});
