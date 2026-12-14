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

/**
 * 원본 눈금 간격을 1, 2, 2.5, 5, 10 에 10의 거듭제곱을 곱한 보기 좋은 간격으로 올립니다.
 * @param rawStep 계산된 원본 눈금 간격
 * @returns 보기 좋은 눈금 간격
 */
function niceStep(rawStep: number): number {
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const ratio = rawStep / magnitude;
    const candidate = [1, 2, 2.5, 5, 10].find((c) => ratio <= c + 1e-9) ?? 10;
    return candidate * magnitude;
}

/**
 * Y 축 범위와 눈금 계산 결과입니다.
 */
export interface YAxisScale {
    /** 축의 최소 값과 최대 값입니다. */
    domain: [number, number];
    /** 축에 표시할 눈금 값 목록입니다. */
    ticks: number[];
}

/**
 * 차트 데이터의 Y 값 범위에 맞는 축 범위와 눈금을 계산합니다.
 * 모든 Y 값이 같으면 0 을 포함한 범위를 사용하며, 가장 작은 막대가 보이도록 하단 눈금을 한 칸 더 내립니다.
 * @param data 차트 데이터 목록
 * @returns 축 범위(domain)와 눈금(ticks)
 */
export function getYAxisScale(data: ChartDataPoint[]): YAxisScale {
    const values = data.map((p) => p.y);
    let min = values.length > 0 ? Math.min(...values) : 0;
    let max = values.length > 0 ? Math.max(...values) : 0;

    // 모든 값이 같으면 0 기준 범위 사용
    if (min === max) {
        min = Math.min(min, 0);
        max = Math.max(max, 0);
        if (min === max) max = 1;
    }

    const step = niceStep((max - min) / 4);

    // 가장 작은 막대 보이도록 유지
    let lowerIndex = Math.floor(min / step);
    if (min - lowerIndex * step < step / 2) lowerIndex--;

    // 전부 음수일 때 막대가 상단에서 매달리도록 조정
    let upperIndex = Math.ceil(max / step);
    if (max < 0 && upperIndex * step - max < step / 2) upperIndex++;

    if (min >= 0) lowerIndex = Math.max(lowerIndex, 0);
    if (max <= 0) upperIndex = Math.min(upperIndex, 0);

    // 부동소수점 오차 제거
    const decimals = Math.max(0, 1 - Math.floor(Math.log10(step)));

    const ticks: number[] = [];
    for (let i = lowerIndex; i <= upperIndex; i++) {
        ticks.push(Number((i * step).toFixed(decimals)));
    }

    return { domain: [ticks[0], ticks[ticks.length - 1]], ticks };
}