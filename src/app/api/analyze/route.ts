import { NextResponse } from "next/server";
import OpenAI from "openai";

interface AnalyzeRequest {
    symbol: string;
    price: number;
    rsi: number;
    macd: { macd: number; signal: number; histogram: number };
    ma50: number;
    ma200: number;
    bollingerBands: { upper: number; middle: number; lower: number };
    support: number;
    resistance: number;
    volume: string;
    trend: string;
    interval: string;
}

export async function POST(request: Request) {
    try {
        const data: AnalyzeRequest = await request.json();

        if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === "your_groq_api_key_here") {
            return NextResponse.json(
                { error: "No Groq API key set. Add GROQ_API_KEY=your_key to .env.local and restart the dev server." },
                { status: 500 }
            );
        }

        // Pre-rule signals
        const rsiSignal =
            data.rsi > 70
                ? "OVERBOUGHT (bearish pressure)"
                : data.rsi < 30
                    ? "OVERSOLD (bullish pressure)"
                    : "NEUTRAL";

        const macdSignal =
            data.macd.macd > data.macd.signal ? "BULLISH CROSSOVER" : "BEARISH CROSSOVER";

        const maSignal =
            data.price > data.ma200
                ? "Price above MA200 (long-term bullish)"
                : "Price below MA200 (long-term bearish)";

        const bbSignal =
            data.price > data.bollingerBands.upper
                ? "Price above upper Bollinger Band (overbought zone)"
                : data.price < data.bollingerBands.lower
                    ? "Price below lower Bollinger Band (oversold zone)"
                    : "Price within Bollinger Bands";

        const systemPrompt = `You are a professional crypto trading analyst with 10+ years of experience. You analyze technical indicators and provide realistic, data-driven trading recommendations. You always respond with valid JSON only — no markdown, no extra text.`;

        const userPrompt = `Analyze the following crypto market data and return a JSON trading recommendation.

MARKET DATA:
- Symbol: ${data.symbol}
- Current Price: $${data.price.toLocaleString()}
- Timeframe: ${data.interval}
- Overall Trend: ${data.trend}
- Volume: ${data.volume}

TECHNICAL INDICATORS:
- RSI (14): ${data.rsi} — ${rsiSignal}
- MACD: ${data.macd.macd} | Signal: ${data.macd.signal} | Histogram: ${data.macd.histogram} — ${macdSignal}
- MA50: $${data.ma50.toLocaleString()} | MA200: $${data.ma200.toLocaleString()} — ${maSignal}
- Bollinger Bands: Upper $${data.bollingerBands.upper} | Middle $${data.bollingerBands.middle} | Lower $${data.bollingerBands.lower} — ${bbSignal}

KEY LEVELS:
- Support: $${data.support.toLocaleString()}
- Resistance: $${data.resistance.toLocaleString()}

Respond ONLY with this exact JSON structure (no extra text, no markdown):
{
  "direction": "BULLISH" or "BEARISH" or "SIDEWAYS",
  "signal": "BUY" or "SELL" or "HOLD",
  "entryPrice": <number>,
  "stopLoss": <number>,
  "takeProfit": <number>,
  "confidence": <integer between 30 and 85>,
  "reasoning": "<2-3 sentences explaining key reasons for this signal>",
  "riskReward": "<ratio like 1:2.5>",
  "keyRisks": "<1-2 sentences about what could invalidate this setup>",
  "marketSentiment": "FEAR" or "GREED" or "NEUTRAL" or "EXTREME FEAR" or "EXTREME GREED"
}`;

        // Groq is OpenAI-compatible — just swap the baseURL + key
        const openai = new OpenAI({
            apiKey: process.env.GROQ_API_KEY,
            baseURL: "https://api.groq.com/openai/v1",
        });

        const completion = await openai.chat.completions.create({
            model: "llama-3.3-70b-versatile",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
            ],
            temperature: 0.4,
            max_tokens: 600,
            response_format: { type: "json_object" },
        });

        const text = completion.choices[0]?.message?.content ?? "";

        const analysis = JSON.parse(text);

        return NextResponse.json({
            ...analysis,
            symbol: data.symbol,
            analyzedAt: new Date().toISOString(),
        });

    } catch (error) {
        console.error("Analysis error:", error);

        const errMsg = error instanceof Error ? error.message : String(error);
        let userMsg = "AI analysis failed. Check your API key and try again.";

        if (errMsg.includes("401") || errMsg.includes("invalid_api_key") || errMsg.includes("Unauthorized")) {
            userMsg = "Invalid Groq API key. Check your GROQ_API_KEY in .env.local and restart the server.";
        } else if (errMsg.includes("429") || errMsg.includes("rate_limit")) {
            userMsg = "Groq rate limit reached. Wait a moment and try again.";
        }

        return NextResponse.json({ error: userMsg }, { status: 500 });
    }
}
