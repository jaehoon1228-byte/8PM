import type { ChartDataPoint } from "@/types/dashboard";

export type GraphChartType = "bar" | "line";

export interface ParsedGraphMessage {
    // <GraphData> 태그를 제거한 텍스트
    cleanText: string;
    // Recharts 시각화용 데이터
    chartData: ChartDataPoint[];
    // 차트 타입
    chartType?: GraphChartType;
}

/**
 * 차트 Y 값을 유한한 숫자로 변환합니다.
 * 숫자 또는 공백이 아닌 숫자 문자열만 허용하며, null/빈 문자열/불리언 등은 undefined 를 반환합니다.
 * @param value 변환할 원본 값
 * @returns 유한한 숫자, 변환할 수 없으면 undefined
 */
function toFiniteNumber(value: unknown): number | undefined {
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : undefined;
    }
    if (typeof value === "string" && value.trim() !== "") {
        const num = Number(value);
        return Number.isFinite(num) ? num : undefined;
    }
    return undefined;
}

export function parseGraphDataFromText(rawText: string): ParsedGraphMessage {
    if (!rawText || !rawText.includes("<GraphData")) {
        return {
            cleanText: rawText,
            chartData: [],
        }
    }

    const graphTagRegex = /<GraphData(?:\s+type=["']([^"']*)["'])?\s*>([\s\S]*?)<\/GraphData>/i;
    const match = rawText.match(graphTagRegex);

    if (!match) {
        return {
            cleanText: rawText,
            chartData: [],
        };
    }

    const rawType = match[1]?.trim().toLowerCase();
    const innerContent = match[2]?.trim() ?? "";
    const chartType: GraphChartType = rawType === "line" ? "line" : "bar";

    // 태그가 여러 개여도 모두 제거하도록 전역 정규식 사용 (replace 는 lastIndex 를 초기화하므로 재사용 문제 없음)
    const allGraphTagsRegex = new RegExp(graphTagRegex.source, "gi");

    // 태그를 제거한 나머지 텍스트 정리
    const cleanText = rawText
        .replace(allGraphTagsRegex, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    let chartData: ChartDataPoint[] = [];

    try {
        // 마크다운 코드블록(```json ... ```)이 감싸져 있는 경우도 대비해 제거
        const normalizedJson = innerContent
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/i, "")
            .trim();

        const parsed = JSON.parse(normalizedJson);

        // { "x": [...], "y": [...] } 형태
        if (
            parsed &&
            Array.isArray(parsed.x) &&
            Array.isArray(parsed.y)
        ) {
            const length = Math.min(parsed.x.length, parsed.y.length);
            const points: ChartDataPoint[] = [];

            for (let i = 0; i < length; i++) {
                const numY = toFiniteNumber(parsed.y[i]);
                if (numY !== undefined) {
                    points.push({
                        x: String(parsed.x[i]),
                        y: numY,
                    });
                }
            }
            chartData = points;
        }
       
    } catch (error) {
        console.error("<GraphData> JSON 파싱 실패:", error);
    }

    return {
        cleanText,
        chartData,
        chartType,
    };
}