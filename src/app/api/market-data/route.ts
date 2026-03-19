import { NextResponse } from "next/server";
import axios from "axios";
import {
    RSI,
    MACD,
    SMA,
    BollingerBands,
} from "technicalindicators";

interface BinanceKline {
    openTime: number;
    open: string;
    high: string;
    low: string;
    close: string;
    volume: string;
    closeTime: number;
}

function calcSupport(lows: number[]): number {
    const recent = lows.slice(-20);
    return Math.min(...recent);
}

function calcResistance(highs: number[]): number {
    const recent = highs.slice(-20);
    return Math.max(...recent);
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get("symbol") || "BTCUSDT";
    const interval = searchParams.get("interval") || "1h";

    try {
        // Fetch candle data from Binance
        const response = await axios.get(
            `https://api.binance.com/api/v3/klines`,
            {
                params: {
                    symbol: symbol.toUpperCase(),
                    interval,
                    limit: 200,
                },
            }
        );

        const klines: BinanceKline[] = response.data.map((k: (string | number)[]) => ({
            openTime: k[0],
            open: k[1],
            high: k[2],
            low: k[3],
            close: k[4],
            volume: k[5],
            closeTime: k[6],
        }));

        const closes = klines.map((k) => parseFloat(k.close));
        const highs = klines.map((k) => parseFloat(k.high));
        const lows = klines.map((k) => parseFloat(k.low));
        const volumes = klines.map((k) => parseFloat(k.volume));

        // RSI (14)
        const rsiValues = RSI.calculate({ values: closes, period: 14 });
        const currentRSI = rsiValues[rsiValues.length - 1];

        // MACD
        const macdValues = MACD.calculate({
            values: closes,
            fastPeriod: 12,
            slowPeriod: 26,
            signalPeriod: 9,
            SimpleMAOscillator: false,
            SimpleMASignal: false,
        });
        const currentMACD = macdValues[macdValues.length - 1];

        // Moving Averages
        const ma50Values = SMA.calculate({ values: closes, period: 50 });
        const ma200Values = SMA.calculate({ values: closes, period: 200 });
        const currentMA50 = ma50Values[ma50Values.length - 1];
        const currentMA200 = ma200Values[ma200Values.length - 1];

        // Bollinger Bands
        const bbValues = BollingerBands.calculate({
            values: closes,
            period: 20,
            stdDev: 2,
        });
        const currentBB = bbValues[bbValues.length - 1];

        // Current price
        const currentPrice = closes[closes.length - 1];

        // Volume analysis (compare last volume to avg)
        const avgVolume = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
        const currentVolume = volumes[volumes.length - 1];
        const volumeStatus =
            currentVolume > avgVolume * 1.5
                ? "high"
                : currentVolume < avgVolume * 0.7
                    ? "low"
                    : "average";

        // Support & Resistance
        const support = calcSupport(lows);
        const resistance = calcResistance(highs);

        // Trend determination
        let trend = "sideways";
        if (currentPrice > currentMA50 && currentMA50 > currentMA200) {
            trend = "uptrend";
        } else if (currentPrice < currentMA50 && currentMA50 < currentMA200) {
            trend = "downtrend";
        } else if (currentPrice > currentMA50) {
            trend = "slightly bullish";
        } else {
            trend = "slightly bearish";
        }

        // Candle data for chart (last 100)
        const chartData = klines.slice(-100).map((k) => ({
            time: Math.floor(k.openTime / 1000),
            open: parseFloat(k.open),
            high: parseFloat(k.high),
            low: parseFloat(k.low),
            close: parseFloat(k.close),
            volume: parseFloat(k.volume),
        }));

        return NextResponse.json({
            symbol,
            interval,
            price: currentPrice,
            rsi: parseFloat(currentRSI?.toFixed(2)),
            macd: {
                macd: parseFloat(currentMACD?.MACD?.toFixed(4) ?? "0"),
                signal: parseFloat(currentMACD?.signal?.toFixed(4) ?? "0"),
                histogram: parseFloat(currentMACD?.histogram?.toFixed(4) ?? "0"),
            },
            ma50: parseFloat(currentMA50?.toFixed(2)),
            ma200: parseFloat(currentMA200?.toFixed(2)),
            bollingerBands: {
                upper: parseFloat(currentBB?.upper?.toFixed(2)),
                middle: parseFloat(currentBB?.middle?.toFixed(2)),
                lower: parseFloat(currentBB?.lower?.toFixed(2)),
            },
            support: parseFloat(support.toFixed(2)),
            resistance: parseFloat(resistance.toFixed(2)),
            volume: volumeStatus,
            trend,
            chartData,
        });
    } catch (error) {
        console.error("Market data error:", error);
        return NextResponse.json(
            { error: "Failed to fetch market data. Check symbol and try again." },
            { status: 500 }
        );
    }
}
