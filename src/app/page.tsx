"use client";
import { useState, useEffect, useRef, useCallback } from "react";

const POPULAR_SYMBOLS = [
    { label: "BTC", value: "BTCUSDT" },
    { label: "ETH", value: "ETHUSDT" },
    { label: "SOL", value: "SOLUSDT" },
    { label: "BNB", value: "BNBUSDT" },
    { label: "XRP", value: "XRPUSDT" },
    { label: "DOGE", value: "DOGEUSDT" },
];

const TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h", "1d"];

interface MarketData {
    symbol: string;
    interval: string;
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
}

interface Analysis {
    direction: string;
    signal: string;
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    confidence: number;
    reasoning: string;
    riskReward: string;
    keyRisks: string;
    marketSentiment: string;
    analyzedAt: string;
    symbol: string;
}

function formatPrice(price: number): string {
    if (!price) return "--";
    if (price < 0.01) return price.toFixed(6);
    if (price < 1) return price.toFixed(4);
    if (price < 100) return price.toFixed(3);
    return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getRSIColor(rsi: number): string {
    if (rsi > 70) return "var(--accent-red)";
    if (rsi < 30) return "var(--accent-green)";
    return "var(--accent-blue)";
}

function getRSILabel(rsi: number): string {
    if (rsi > 80) return "Extreme OB";
    if (rsi > 70) return "Overbought";
    if (rsi < 20) return "Extreme OS";
    if (rsi < 30) return "Oversold";
    return "Neutral";
}

function getTrendColor(trend: string): string {
    if (trend.includes("up") || trend.includes("bull")) return "var(--accent-green)";
    if (trend.includes("down") || trend.includes("bear")) return "var(--accent-red)";
    return "var(--accent-yellow)";
}

function getSentimentClass(sentiment: string): string {
    const s = sentiment?.toLowerCase() || "";
    if (s.includes("extreme fear")) return "sentiment-extreme-fear";
    if (s.includes("fear")) return "sentiment-fear";
    if (s.includes("extreme greed")) return "sentiment-extreme-greed";
    if (s.includes("greed")) return "sentiment-greed";
    return "sentiment-neutral";
}

export default function Home() {
    const [selectedSymbol, setSelectedSymbol] = useState("BTCUSDT");
    const [customSymbol, setCustomSymbol] = useState("");
    const [selectedTF, setSelectedTF] = useState("1h");
    const [marketData, setMarketData] = useState<MarketData | null>(null);
    const [analysis, setAnalysis] = useState<Analysis | null>(null);
    const [loadingMarket, setLoadingMarket] = useState(false);
    const [loadingAnalysis, setLoadingAnalysis] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tvSymbol, setTvSymbol] = useState("BINANCE:BTCUSDT");
    const tvContainerRef = useRef<HTMLDivElement>(null);
    const scriptRef = useRef<HTMLScriptElement | null>(null);

    // Load TradingView widget
    const loadTradingViewWidget = useCallback((sym: string, tf: string) => {
        if (!tvContainerRef.current) return;
        // Clear previous widget
        tvContainerRef.current.innerHTML = "";
        if (scriptRef.current) {
            scriptRef.current.remove();
            scriptRef.current = null;
        }

        const tfMap: Record<string, string> = {
            "1m": "1",
            "5m": "5",
            "15m": "15",
            "1h": "60",
            "4h": "240",
            "1d": "D",
        };
        const interval = tfMap[tf] || "60";

        const container = document.createElement("div");
        container.className = "tradingview-widget-container";
        container.style.width = "100%";
        container.style.height = "100%";

        const widgetDiv = document.createElement("div");
        widgetDiv.id = "tradingview_widget_" + Date.now();
        widgetDiv.style.width = "100%";
        widgetDiv.style.height = "calc(100% - 32px)";
        container.appendChild(widgetDiv);

        tvContainerRef.current.appendChild(container);

        const config = {
            autosize: true,
            symbol: sym,
            interval,
            timezone: "Etc/UTC",
            theme: "dark",
            style: "1",
            locale: "en",
            toolbar_bg: "#13151d",
            enable_publishing: false,
            backgroundColor: "#0a0b0f",
            gridColor: "#1e2235",
            hide_top_toolbar: false,
            hide_legend: false,
            save_image: false,
            container_id: widgetDiv.id,
            studies: ["RSI@tv-basicstudies", "MACD@tv-basicstudies", "MASimple@tv-basicstudies"],
        };

        const script = document.createElement("script");
        script.src = "https://s3.tradingview.com/tv.js";
        script.async = true;
        script.onload = () => {
            if ((window as unknown as Record<string, unknown>).TradingView) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                new (window as any).TradingView.widget(config);
            }
        };
        document.head.appendChild(script);
        scriptRef.current = script;
    }, []);

    useEffect(() => {
        loadTradingViewWidget(tvSymbol, selectedTF);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tvSymbol, selectedTF]);

    const fetchMarketData = useCallback(async (sym: string, tf: string) => {
        setLoadingMarket(true);
        setError(null);
        try {
            const resp = await fetch(`/api/market-data?symbol=${sym}&interval=${tf}`);
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || "Failed to fetch");
            setMarketData(data);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setLoadingMarket(false);
        }
    }, []);

    // Load market data when symbol/tf changes
    useEffect(() => {
        fetchMarketData(selectedSymbol, selectedTF);
    }, [selectedSymbol, selectedTF, fetchMarketData]);

    const handleSymbolSelect = (value: string) => {
        setSelectedSymbol(value);
        setTvSymbol("BINANCE:" + value);
        setAnalysis(null);
    };

    const handleCustomSymbol = () => {
        const sym = customSymbol.trim().toUpperCase();
        if (!sym) return;
        const finalSym = sym.endsWith("USDT") ? sym : sym + "USDT";
        setSelectedSymbol(finalSym);
        setTvSymbol("BINANCE:" + finalSym);
        setAnalysis(null);
        setCustomSymbol("");
    };

    const handleAnalyze = async () => {
        if (!marketData) return;
        setLoadingAnalysis(true);
        setError(null);
        try {
            const resp = await fetch("/api/analyze", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(marketData),
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || "Analysis failed");
            setAnalysis(data);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setLoadingAnalysis(false);
        }
    };

    const symbolForDisplay = selectedSymbol.replace("USDT", "/USDT");

    return (
        <div className="app-wrapper">
            {/* Header */}
            <header className="header">
                <div className="header-logo">
                    <div className="logo-icon">⚡</div>
                    <span className="logo-title">CryptoAI</span>
                    <span className="logo-badge">AI TRADING</span>
                </div>
                <div className="header-right">
                    <div className="live-badge">
                        <div className="live-dot"></div>
                        LIVE DATA
                    </div>
                </div>
            </header>

            {/* Main */}
            <div className="main-content">
                {/* Sidebar */}
                <aside className="sidebar">
                    <div className="sidebar-scroll">

                        {/* Symbol selector */}
                        <div className="card">
                            <div className="card-title">📊 Select Asset</div>
                            <div className="symbol-grid">
                                {POPULAR_SYMBOLS.map((s) => (
                                    <button
                                        key={s.value}
                                        className={`symbol-btn ${selectedSymbol === s.value ? "active" : ""}`}
                                        onClick={() => handleSymbolSelect(s.value)}
                                    >
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                            <div className="custom-symbol-row">
                                <input
                                    type="text"
                                    className="symbol-input"
                                    placeholder="Custom (e.g. ADA)"
                                    value={customSymbol}
                                    onChange={(e) => setCustomSymbol(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && handleCustomSymbol()}
                                />
                                <button
                                    className="symbol-btn"
                                    style={{ padding: "8px 12px" }}
                                    onClick={handleCustomSymbol}
                                >
                                    →
                                </button>
                            </div>
                        </div>

                        {/* Timeframe */}
                        <div className="card">
                            <div className="card-title">⏱ Timeframe</div>
                            <div className="timeframe-row">
                                {TIMEFRAMES.map((tf) => (
                                    <button
                                        key={tf}
                                        className={`tf-btn ${selectedTF === tf ? "active" : ""}`}
                                        onClick={() => setSelectedTF(tf)}
                                    >
                                        {tf}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Price & ticker */}
                        <div className="card">
                            <div className="card-title">💰 Price</div>
                            {loadingMarket ? (
                                <>
                                    <div className="skeleton" style={{ height: 14, width: "60%", marginBottom: 8 }}></div>
                                    <div className="skeleton" style={{ height: 32, width: "80%" }}></div>
                                </>
                            ) : marketData ? (
                                <div className="price-display">
                                    <div className="price-symbol mono">{symbolForDisplay}</div>
                                    <div className="price-value mono">${formatPrice(marketData.price)}</div>
                                    <div className="price-usd">
                                        Trend:{" "}
                                        <span style={{ color: getTrendColor(marketData.trend), fontWeight: 600 }}>
                                            {marketData.trend.charAt(0).toUpperCase() + marketData.trend.slice(1)}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <div className="price-value" style={{ color: "var(--text-muted)", fontSize: 18 }}>—</div>
                            )}
                        </div>

                        {/* Indicators */}
                        <div className="card">
                            <div className="card-title">📈 Indicators</div>
                            {loadingMarket ? (
                                <div className="indicator-grid">
                                    {[...Array(6)].map((_, i) => (
                                        <div key={i} className="skeleton" style={{ height: 60 }}></div>
                                    ))}
                                </div>
                            ) : marketData ? (
                                <div className="indicator-grid">
                                    <div className="indicator-item">
                                        <div className="indicator-label">RSI (14)</div>
                                        <div className="indicator-value mono" style={{ color: getRSIColor(marketData.rsi) }}>
                                            {marketData.rsi}
                                        </div>
                                        <div className="indicator-sub">{getRSILabel(marketData.rsi)}</div>
                                    </div>
                                    <div className="indicator-item">
                                        <div className="indicator-label">MACD</div>
                                        <div
                                            className="indicator-value mono"
                                            style={{ color: marketData.macd.histogram >= 0 ? "var(--accent-green)" : "var(--accent-red)", fontSize: 12 }}
                                        >
                                            {marketData.macd.macd?.toFixed(2)}
                                        </div>
                                        <div className="indicator-sub">
                                            Hist: <span style={{ color: marketData.macd.histogram >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                                                {marketData.macd.histogram?.toFixed(2)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="indicator-item">
                                        <div className="indicator-label">MA 50</div>
                                        <div className="indicator-value mono blue-text" style={{ fontSize: 12 }}>
                                            ${formatPrice(marketData.ma50)}
                                        </div>
                                        <div className="indicator-sub">
                                            {marketData.price > marketData.ma50 ? "↑ Above" : "↓ Below"}
                                        </div>
                                    </div>
                                    <div className="indicator-item">
                                        <div className="indicator-label">MA 200</div>
                                        <div
                                            className="indicator-value mono"
                                            style={{ color: marketData.price > marketData.ma200 ? "var(--accent-green)" : "var(--accent-red)", fontSize: 12 }}
                                        >
                                            ${formatPrice(marketData.ma200)}
                                        </div>
                                        <div className="indicator-sub">
                                            {marketData.price > marketData.ma200 ? "↑ Bull" : "↓ Bear"}
                                        </div>
                                    </div>
                                    <div className="indicator-item">
                                        <div className="indicator-label">Support</div>
                                        <div className="indicator-value mono bullish-text" style={{ fontSize: 12 }}>
                                            ${formatPrice(marketData.support)}
                                        </div>
                                        <div className="indicator-sub">20-candle low</div>
                                    </div>
                                    <div className="indicator-item">
                                        <div className="indicator-label">Resistance</div>
                                        <div className="indicator-value mono bearish-text" style={{ fontSize: 12 }}>
                                            ${formatPrice(marketData.resistance)}
                                        </div>
                                        <div className="indicator-sub">20-candle high</div>
                                    </div>
                                </div>
                            ) : (
                                <div style={{ color: "var(--text-muted)", fontSize: 13 }}>Select a symbol to load indicators</div>
                            )}
                        </div>

                        {/* Bollinger Bands */}
                        {marketData && (
                            <div className="card">
                                <div className="card-title">🎯 Bollinger Bands (20)</div>
                                <div className="sr-grid">
                                    <div className="sr-item">
                                        <div className="indicator-label">Upper</div>
                                        <div className="indicator-value mono bearish-text" style={{ fontSize: 12 }}>
                                            ${formatPrice(marketData.bollingerBands.upper)}
                                        </div>
                                    </div>
                                    <div className="sr-item">
                                        <div className="indicator-label">Middle</div>
                                        <div className="indicator-value mono blue-text" style={{ fontSize: 12 }}>
                                            ${formatPrice(marketData.bollingerBands.middle)}
                                        </div>
                                    </div>
                                    <div className="sr-item">
                                        <div className="indicator-label">Lower</div>
                                        <div className="indicator-value mono bullish-text" style={{ fontSize: 12 }}>
                                            ${formatPrice(marketData.bollingerBands.lower)}
                                        </div>
                                    </div>
                                    <div className="sr-item">
                                        <div className="indicator-label">Volume</div>
                                        <div
                                            className="indicator-value"
                                            style={{
                                                fontSize: 12,
                                                fontWeight: 700,
                                                textTransform: "capitalize",
                                                color:
                                                    marketData.volume === "high"
                                                        ? "var(--accent-green)"
                                                        : marketData.volume === "low"
                                                            ? "var(--accent-red)"
                                                            : "var(--accent-yellow)",
                                            }}
                                        >
                                            {marketData.volume}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                    </div>{/* end sidebar-scroll */}

                    <div className="sidebar-footer">
                        {/* Analyze button */}
                        <button
                            className="analyze-btn"
                            onClick={handleAnalyze}
                            disabled={loadingAnalysis || !marketData}
                        >
                            {loadingAnalysis ? (
                                <>
                                    <div className="spinner"></div>
                                    Analyzing...
                                </>
                            ) : (
                                <>🤖 AI Analyze</>
                            )}
                        </button>

                        {error && (
                            <div
                                style={{
                                    background: "var(--accent-red-dim)",
                                    border: "1px solid rgba(239,68,68,0.3)",
                                    borderRadius: 8,
                                    padding: "10px 12px",
                                    fontSize: 12,
                                    color: "var(--accent-red)",
                                }}
                            >
                                ⚠️ {error}
                            </div>
                        )}

                        {/* Disclaimer */}
                        <div className="disclaimer">
                            <span>⚠️</span>
                            <span>
                                <strong>Disclaimer:</strong> Not financial advice. Crypto is volatile. AI can be wrong.
                            </span>
                        </div>
                    </div>{/* end sidebar-footer */}
                </aside>

                {/* Right: chart + analysis */}
                <div className="right-column">
                    <div className="chart-and-analysis">
                        {/* Chart */}
                        <div className="chart-area" style={{ flex: 1 }}>
                            <div className="chart-header">
                                <div className="chart-title-info">
                                    <span className="chart-symbol">{symbolForDisplay}</span>
                                    <span className="chart-interval-badge">{selectedTF}</span>
                                    {marketData && (
                                        <span
                                            style={{
                                                fontSize: 13,
                                                fontWeight: 600,
                                                color: getTrendColor(marketData.trend),
                                                fontFamily: "JetBrains Mono",
                                            }}
                                        >
                                            {marketData.trend.toUpperCase()}
                                        </span>
                                    )}
                                </div>
                                {marketData && (
                                    <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
                                        <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
                                            S: <span style={{ color: "var(--accent-green)", fontFamily: "JetBrains Mono" }}>${formatPrice(marketData.support)}</span>
                                        </span>
                                        <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
                                            R: <span style={{ color: "var(--accent-red)", fontFamily: "JetBrains Mono" }}>${formatPrice(marketData.resistance)}</span>
                                        </span>
                                    </div>
                                )}
                            </div>
                            <div className="tradingview-wrap" ref={tvContainerRef} />
                        </div>

                        {/* Analysis Panel */}
                        <div className="analysis-panel">
                            {!analysis ? (
                                <div className="empty-state fade-in">
                                    <div className="empty-icon">🤖</div>
                                    <div className="empty-title">Ready to Analyze</div>
                                    <div className="empty-sub">
                                        Select an asset, choose your timeframe, then click{" "}
                                        <strong>AI Analyze</strong> to get a trading recommendation.
                                    </div>
                                    {loadingAnalysis && (
                                        <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                                            {[...Array(4)].map((_, i) => (
                                                <div key={i} className="skeleton" style={{ height: 16, width: `${90 - i * 10}%` }} />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                                    {/* Header */}
                                    <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
                                        🤖 AI ANALYSIS — {analysis.symbol?.replace("USDT", "/USDT")}
                                    </div>

                                    {/* Signal card */}
                                    <div
                                        className={`signal-card ${analysis.direction === "BULLISH"
                                            ? "bullish"
                                            : analysis.direction === "BEARISH"
                                                ? "bearish"
                                                : "sideways"
                                            }`}
                                    >
                                        <div className="signal-header">
                                            <div
                                                className="signal-direction"
                                                style={{
                                                    color:
                                                        analysis.direction === "BULLISH"
                                                            ? "var(--accent-green)"
                                                            : analysis.direction === "BEARISH"
                                                                ? "var(--accent-red)"
                                                                : "var(--accent-yellow)",
                                                }}
                                            >
                                                {analysis.direction === "BULLISH" ? "↑" : analysis.direction === "BEARISH" ? "↓" : "→"}{" "}
                                                {analysis.direction}
                                            </div>
                                            <div
                                                className={`signal-badge ${analysis.signal === "BUY"
                                                    ? "badge-buy"
                                                    : analysis.signal === "SELL"
                                                        ? "badge-sell"
                                                        : "badge-hold"
                                                    }`}
                                            >
                                                {analysis.signal}
                                            </div>
                                        </div>

                                        {/* Confidence bar */}
                                        <div className="confidence-row">
                                            <div className="confidence-label-row">
                                                <span style={{ color: "var(--text-secondary)" }}>Confidence</span>
                                                <span style={{ fontWeight: 700, fontFamily: "JetBrains Mono" }}>
                                                    {analysis.confidence}%
                                                </span>
                                            </div>
                                            <div className="confidence-bar-track">
                                                <div
                                                    className="confidence-bar-fill"
                                                    style={{ width: `${analysis.confidence}%` }}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ fontSize: 12, color: "var(--text-secondary)", display: 'flex', justifyContent: 'space-between' }}>
                                            <span>Market Sentiment: <span className={getSentimentClass(analysis.marketSentiment)} style={{ fontWeight: 600 }}>{analysis.marketSentiment}</span></span>
                                            <span>R/R: <span style={{ color: "var(--accent-blue)", fontFamily: "JetBrains Mono", fontWeight: 600 }}>{analysis.riskReward}</span></span>
                                        </div>
                                    </div>

                                    {/* Trade levels */}
                                    <div className="card" style={{ padding: "12px" }}>
                                        <div className="card-title">📍 Trade Levels</div>
                                        <div className="trade-levels">
                                            <div className="level-item">
                                                <div className="level-label">Entry</div>
                                                <div className="level-value level-entry mono">${formatPrice(analysis.entryPrice)}</div>
                                            </div>
                                            <div className="level-item">
                                                <div className="level-label">Stop Loss</div>
                                                <div className="level-value level-sl mono">${formatPrice(analysis.stopLoss)}</div>
                                            </div>
                                            <div className="level-item">
                                                <div className="level-label">Take Profit</div>
                                                <div className="level-value level-tp mono">${formatPrice(analysis.takeProfit)}</div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* AI Reasoning */}
                                    <div className="card" style={{ padding: "12px" }}>
                                        <div className="card-title">💡 AI Reasoning</div>
                                        <div className="reasoning-box">{analysis.reasoning}</div>
                                    </div>

                                    {/* Key risks */}
                                    <div className="card" style={{ padding: "12px" }}>
                                        <div className="card-title">⚠️ Key Risks</div>
                                        <div
                                            className="reasoning-box"
                                            style={{ borderColor: "rgba(239,68,68,0.2)", background: "var(--accent-red-dim)" }}
                                        >
                                            {analysis.keyRisks}
                                        </div>
                                    </div>

                                    {/* Meta */}
                                    <div className="meta-row">
                                        <span>Powered by Gemini AI</span>
                                        <span>{new Date(analysis.analyzedAt).toLocaleTimeString()}</span>
                                    </div>

                                    {/* Re-analyze */}
                                    <button
                                        className="analyze-btn"
                                        onClick={handleAnalyze}
                                        disabled={loadingAnalysis}
                                        style={{ background: "linear-gradient(135deg, #1e2235, #2a2f47)", fontSize: 13 }}
                                    >
                                        {loadingAnalysis ? (
                                            <><div className="spinner" />&nbsp;Re-analyzing...</>
                                        ) : (
                                            "🔄 Re-analyze"
                                        )}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
