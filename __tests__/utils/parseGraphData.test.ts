import { afterEach, describe, expect, it, vi } from "vitest";
import { getYAxisScale, parseGraphDataFromText } from "@/utils/parseGraphData";

/**
 * `<GraphData>` 태그 하나를 포함한 응답 문자열을 만듭니다.
 * @param json 태그 안에 넣을 JSON 문자열
 * @param type 차트 타입 속성 (생략 가능)
 * @returns 태그가 포함된 응답 문자열
 */
function withGraph(json: string, type?: string): string {
    const attr = type ? ` type="${type}"` : "";
    return `분석 결과입니다.\n<GraphData${attr}>${json}</GraphData>\n끝`;
}

describe("parseGraphDataFromText", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe("태그가 없는 경우", () => {
        it("원문을 그대로 반환하고 차트 데이터는 비어 있는가?", () => {
            const result = parseGraphDataFromText("일반 답변입니다.");

            expect(result).toEqual({
                cleanText: "일반 답변입니다.",
                chartData: [],
            });
        });

        it("빈 문자열이면 빈 원문을 그대로 반환하는가?", () => {
            expect(parseGraphDataFromText("")).toEqual({
                cleanText: "",
                chartData: [],
            });
        });
    });

    describe("차트 타입", () => {
        it("type 속성이 없으면 bar 를 사용하는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":["a"],"y":[1]}'),
            );
            expect(result.chartType).toBe("bar");
        });

        it("type 이 line 이면 line 을 사용하는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":["a"],"y":[1]}', "LINE"),
            );
            expect(result.chartType).toBe("line");
        });

        it("알 수 없는 type 은 bar 를 사용하는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":["a"],"y":[1]}', "pie"),
            );
            expect(result.chartType).toBe("bar");
        });

        it("작은따옴표로 감싼 type 속성도 인식하는가?", () => {
            const result = parseGraphDataFromText(
                `<GraphData type='line'>{"x":["a"],"y":[1]}</GraphData>`,
            );
            expect(result.chartType).toBe("line");
        });
    });

    describe("차트 데이터", () => {
        it("x, y 배열을 ChartDataPoint 목록으로 변환하는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":["1월","2월"],"y":[10,20.5]}'),
            );
            expect(result.chartData).toEqual([
                { x: "1월", y: 10 },
                { x: "2월", y: 20.5 },
            ]);
        });

        it("x 는 항상 문자열로 변환하는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":[1,2],"y":[3,4]}'),
            );
            expect(result.chartData).toEqual([
                { x: "1", y: 3 },
                { x: "2", y: 4 },
            ]);
        });

        it("숫자 문자열과 공백이 낀 숫자 문자열 Y 값은 숫자로 변환하는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":["a","b"],"y":["12.5"," 7 "]}'),
            );
            expect(result.chartData).toEqual([
                { x: "a", y: 12.5 },
                { x: "b", y: 7 },
            ]);
        });

        it("숫자로 볼 수 없는 Y 값(null, 빈 문자열, 불리언, 일반 문자열, Infinity)은 건너뛰는가?", () => {
            const result = parseGraphDataFromText(
                withGraph(
                    '{"x":["a","b","c","d","e","f","g"],"y":[1,null,"",false,"abc","   ","Infinity"]}',
                ),
            );
            expect(result.chartData).toEqual([{ x: "a", y: 1 }]);
        });

        it("x 와 y 길이가 다르면 짧은 쪽에 맞추는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":["a","b","c"],"y":[1,2]}'),
            );
            expect(result.chartData).toEqual([
                { x: "a", y: 1 },
                { x: "b", y: 2 },
            ]);
        });

        it("마크다운 코드블록으로 감싼 JSON 도 파싱하는가?", () => {
            const json = '```json\n{"x":["a"],"y":[5]}\n```';
            const result = parseGraphDataFromText(withGraph(json));
            expect(result.chartData).toEqual([{ x: "a", y: 5 }]);
        });

        it("x 또는 y 가 배열이 아니면 차트 데이터는 비어 있는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":"a","y":[1]}'),
            );
            expect(result.chartData).toEqual([]);
        });

        it("JSON 파싱에 실패하면 에러를 기록하고 차트 데이터는 비어 있는가?", () => {
            const errorSpy = vi
                .spyOn(console, "error")
                .mockImplementation(() => {});

            const result = parseGraphDataFromText(withGraph("{잘못된 JSON"));

            expect(result.chartData).toEqual([]);
            expect(errorSpy).toHaveBeenCalled();
        });
    });

    describe("표시용 텍스트 정리", () => {
        it("태그를 제거하고 앞뒤 공백을 정리하는가?", () => {
            const result = parseGraphDataFromText(
                withGraph('{"x":["a"],"y":[1]}'),
            );
            expect(result.cleanText).toBe("분석 결과입니다.\n\n끝");
        });

        it("태그가 여러 개여도 모두 제거하는가?", () => {
            const text = [
                "첫 번째",
                '<GraphData>{"x":["a"],"y":[1]}</GraphData>',
                "두 번째",
                '<GraphData type="line">{"x":["b"],"y":[2]}</GraphData>',
                "끝",
            ].join("\n");

            const result = parseGraphDataFromText(text);

            expect(result.cleanText).not.toContain("<GraphData");
            expect(result.cleanText).toContain("첫 번째");
            expect(result.cleanText).toContain("두 번째");
        });

        it("연속된 빈 줄 3개 이상은 빈 줄 하나로 줄이는가?", () => {
            const text = `앞\n\n\n\n<GraphData>{"x":[],"y":[]}</GraphData>\n\n\n\n뒤`;

            const result = parseGraphDataFromText(text);

            expect(result.cleanText).toBe("앞\n\n뒤");
        });
    });
});

describe("getYAxisScale", () => {
    /**
     * Y 값 배열로 차트 데이터 목록을 만듭니다.
     * @param ys Y 값 배열
     * @returns ChartDataPoint 목록
     */
    function toPoints(ys: number[]) {
        return ys.map((y, i) => ({ x: String(i), y }));
    }

    it("작은 소수 값 범위는 0.2 단위 눈금으로 계산하는가?", () => {
        const result = getYAxisScale(toPoints([99.25, 98.76, 99.21]));

        expect(result.domain).toEqual([98.6, 99.4]);
        expect(result.ticks).toEqual([98.6, 98.8, 99, 99.2, 99.4]);
    });

    it("양수 값 범위의 하단은 0 부터 시작하는가?", () => {
        const result = getYAxisScale(toPoints([1189, 993, 396, 1784, 1789]));

        expect(result.domain).toEqual([0, 2000]);
    });

    it("값이 하나뿐이면 0 부터 값을 포함하는 범위를 사용하는가?", () => {
        const result = getYAxisScale(toPoints([5]));

        expect(result.domain[0]).toBe(0);
        expect(result.domain[1]).toBeGreaterThanOrEqual(5);
    });

    it("모든 값이 0 이면 0 부터 1 까지 범위를 사용하는가?", () => {
        const result = getYAxisScale(toPoints([0, 0]));

        expect(result.domain).toEqual([0, 1]);
    });

    it("음수 값 범위의 상단은 0 이하로 유지되는가?", () => {
        const result = getYAxisScale(toPoints([-99.25, -98.76, -99.21]));

        expect(result.domain).toEqual([-99.4, -98.6]);
    });

    it("양수와 음수가 섞이면 두 값을 모두 포함하는 범위를 사용하는가?", () => {
        const [min, max] = getYAxisScale(toPoints([-10, 10])).domain;

        expect(min).toBeLessThan(-10);
        expect(max).toBeGreaterThanOrEqual(10);
    });
});
