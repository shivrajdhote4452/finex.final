"""Static, versioned Guided Learning Path curriculum for Indian equity beginners."""

from dataclasses import dataclass
from typing import Dict, List, Optional


@dataclass(frozen=True)
class QuizQuestion:
    question: str
    options: List[str]
    correct_index: int
    explanation: str


@dataclass(frozen=True)
class LessonDef:
    id: str
    module_id: str
    title: str
    summary: str
    body: str
    estimated_minutes: int
    quiz: List[QuizQuestion]


@dataclass(frozen=True)
class ModuleDef:
    id: str
    title: str
    description: str
    order: int


CURRICULUM_VERSION = "1.0.0"

MODULES: List[ModuleDef] = [
    ModuleDef(
        id="m1-market-basics",
        title="Module 1: Market Basics",
        description="Understand shares, Indian exchanges, demat accounts, and order types.",
        order=1,
    ),
    ModuleDef(
        id="m2-reading-a-stock",
        title="Module 2: Reading a Stock",
        description="Distinguish price from value, read basic ratios, and interpret price charts.",
        order=2,
    ),
    ModuleDef(
        id="m3-risk-management",
        title="Module 3: Risk Management",
        description="Learn diversification, position sizing, and stop-loss concepts.",
        order=3,
    ),
    ModuleDef(
        id="m4-paper-trading-practice",
        title="Module 4: Paper-Trading Practice",
        description="Plan simulated trades, keep a journal, and review outcomes objectively.",
        order=4,
    ),
]

LESSONS: List[LessonDef] = [
    # Module 1
    LessonDef(
        id="what-is-a-share",
        module_id="m1-market-basics",
        title="What a Share Represents",
        summary="Ownership units in a company, equity capital, and why share prices move.",
        body=(
            "A share represents a fractional unit of ownership in a listed company. When a business raises "
            "equity capital from the public, it divides ownership into shares that trade on stock exchanges.\n\n"
            "Shareholders participate in the company's long-term business outcomes. If the business grows "
            "earnings and cash flows over time, demand for its shares may rise; if results disappoint, "
            "prices can fall. Share prices fluctuate every trading day based on buyer and seller expectations."
        ),
        estimated_minutes=4,
        quiz=[
            QuizQuestion(
                question="What does owning one equity share of a listed company represent?",
                options=[
                    "A guaranteed fixed interest payment",
                    "A fractional unit of ownership in the company",
                    "A government bond",
                    "A bank fixed deposit",
                ],
                correct_index=1,
                explanation="An equity share represents fractional ownership in the company, not a fixed-income promise.",
            ),
            QuizQuestion(
                question="Why do share prices change during market hours?",
                options=[
                    "Exchanges randomly reset prices every hour",
                    "Supply and demand from buyers and sellers",
                    "Only once a year after annual reports",
                    "Bank holidays",
                ],
                correct_index=1,
                explanation="Prices move continuously based on supply and demand from market participants.",
            ),
            QuizQuestion(
                question="Do equity shares guarantee positive returns?",
                options=[
                    "Yes, always",
                    "Yes, for large companies",
                    "No, equity carries market risk",
                    "Only on Mondays",
                ],
                correct_index=2,
                explanation="Equity investments carry market risk and do not guarantee returns.",
            ),
        ],
    ),
    LessonDef(
        id="nse-bse-demat-broker",
        module_id="m1-market-basics",
        title="NSE, BSE, Demat & Brokers",
        summary="How Indian stock exchanges, depositories, and SEBI-registered brokers work together.",
        body=(
            "In India, equities primarily trade on two national exchanges: the National Stock Exchange (NSE) "
            "and the Bombay Stock Exchange (BSE). Exchanges match buy and sell orders transparently.\n\n"
            "To participate, an investor uses a SEBI-registered stockbroker to place orders, a bank account "
            "for funds, and a Demat (dematerialised) account with NSDL or CDSL to hold shares electronically."
        ),
        estimated_minutes=5,
        quiz=[
            QuizQuestion(
                question="What is the role of a Demat account in India?",
                options=[
                    "To store shares in electronic form",
                    "To print physical paper certificates",
                    "To replace a bank savings account",
                    "To set company dividends",
                ],
                correct_index=0,
                explanation="A Demat account holds securities in electronic (dematerialised) form.",
            ),
            QuizQuestion(
                question="Which two are India's primary national equity exchanges?",
                options=["NYSE and NASDAQ", "NSE and BSE", "LSE and TSE", "MCX and RBI"],
                correct_index=1,
                explanation="NSE and BSE are India's primary national stock exchanges for equities.",
            ),
            QuizQuestion(
                question="Who executes your buy/sell order on the exchange?",
                options=[
                    "A SEBI-registered stockbroker",
                    "The company CEO",
                    "A mutual fund distributor",
                    "Your employer",
                ],
                correct_index=0,
                explanation="Orders are routed to the exchange through a SEBI-registered stockbroker.",
            ),
        ],
    ),
    LessonDef(
        id="order-types-and-charges",
        module_id="m1-market-basics",
        title="Order Types & Transaction Charges",
        summary="Market vs limit orders and the statutory charges on Indian equity trades.",
        body=(
            "A Market order executes immediately at the best available price in the order book, prioritising "
            "speed over price certainty. A Limit order lets you specify the maximum price you will pay to "
            "buy, or the minimum price you will accept to sell, prioritising price control.\n\n"
            "Real-world equity trades in India also incur brokerage, Securities Transaction Tax (STT), "
            "exchange transaction charges, GST, and stamp duty."
        ),
        estimated_minutes=5,
        quiz=[
            QuizQuestion(
                question="Which order type prioritises immediate execution at the current market price?",
                options=["Limit order", "Market order", "GTC order", "Dividend order"],
                correct_index=1,
                explanation="A Market order executes immediately at the best available market price.",
            ),
            QuizQuestion(
                question="What does a Buy Limit order do?",
                options=[
                    "Buys at any price",
                    "Buys only at or below your specified limit price",
                    "Sells your existing shares",
                    "Guarantees a profit",
                ],
                correct_index=1,
                explanation="A Buy Limit order sets the maximum price you are willing to pay.",
            ),
            QuizQuestion(
                question="Which statutory tax applies to equity delivery trades in India?",
                options=["STT (Securities Transaction Tax)", "Property tax", "Customs duty", "Toll tax"],
                correct_index=0,
                explanation="Securities Transaction Tax (STT) is levied on equity transactions on Indian exchanges.",
            ),
        ],
    ),
    # Module 2
    LessonDef(
        id="price-vs-value",
        module_id="m2-reading-a-stock",
        title="Price vs Value",
        summary="Why a low share price does not automatically mean a cheap stock.",
        body=(
            "Beginners often confuse a stock's per-share price with its underlying value. A company trading "
            "at ₹200 per share is not automatically cheaper than one trading at ₹2,000 per share.\n\n"
            "Market capitalisation equals share price multiplied by total shares outstanding. Evaluating "
            "a business requires looking at total valuation relative to earnings, cash flows, and debt."
        ),
        estimated_minutes=4,
        quiz=[
            QuizQuestion(
                question="How is Market Capitalisation calculated?",
                options=[
                    "Share price × total shares outstanding",
                    "Share price + annual profit",
                    "Revenue ÷ share price",
                    "Dividend × 100",
                ],
                correct_index=0,
                explanation="Market capitalisation is the share price multiplied by total outstanding shares.",
            ),
            QuizQuestion(
                question="Is a ₹100 stock always cheaper in valuation than a ₹1,000 stock?",
                options=[
                    "Yes, always",
                    "No, valuation depends on earnings and shares outstanding",
                    "Only in banking",
                    "Yes, if it is on BSE",
                ],
                correct_index=1,
                explanation="Per-share price alone does not measure valuation; market cap and fundamentals matter.",
            ),
            QuizQuestion(
                question="Which metric helps compare total company size?",
                options=["Market capitalisation", "Ticker length", "Face value only", "52-week low"],
                correct_index=0,
                explanation="Market capitalisation reflects the total equity market value of a company.",
            ),
        ],
    ),
    LessonDef(
        id="pe-and-basics",
        module_id="m2-reading-a-stock",
        title="P/E Ratio & Basic Fundamentals",
        summary="How to read Price-to-Earnings (P/E) and why sector context matters.",
        body=(
            "The Price-to-Earnings (P/E) ratio compares a company's share price to its Earnings Per Share "
            "(EPS). A P/E of 20 means investors are paying ₹20 for every ₹1 of annual earnings.\n\n"
            "A high or low P/E has no universal meaning on its own. Comparing P/E against peers in the "
            "same sector, historical ranges, and earnings growth helps provide context."
        ),
        estimated_minutes=5,
        quiz=[
            QuizQuestion(
                question="What does the P/E ratio divide?",
                options=[
                    "Share price by Earnings Per Share (EPS)",
                    "Debt by Equity",
                    "Revenue by Cash",
                    "Volume by Price",
                ],
                correct_index=0,
                explanation="P/E = Share Price / Earnings Per Share (EPS).",
            ),
            QuizQuestion(
                question="Why should P/E be compared within the same sector?",
                options=[
                    "Different sectors have different growth and capital structures",
                    "Exchanges require it",
                    "It is illegal to compare across sectors",
                    "P/E is only for IT stocks",
                ],
                correct_index=0,
                explanation="Sector peers share similar business economics, making P/E comparisons more meaningful.",
            ),
            QuizQuestion(
                question="Does a low P/E guarantee a stock will rise?",
                options=[
                    "Yes, always",
                    "No, a low P/E can also reflect weak fundamentals",
                    "Yes, within 30 days",
                    "Only for PSU stocks",
                ],
                correct_index=1,
                explanation="A low P/E may reflect market concerns about future earnings; it is not a guarantee.",
            ),
        ],
    ),
    LessonDef(
        id="candlestick-chart-basics",
        module_id="m2-reading-a-stock",
        title="Candlestick & Chart Reading Basics",
        summary="Reading Open, High, Low, Close (OHLC) candles and trading volume.",
        body=(
            "A candlestick summarises four prices for a chosen timeframe: Open, High, Low, and Close (OHLC). "
            "The body shows the range between Open and Close, while the wicks show the High and Low.\n\n"
            "Volume shows how many shares traded during that period. Charts help visualise past price "
            "behaviour, but past patterns do not guarantee future price movements."
        ),
        estimated_minutes=5,
        quiz=[
            QuizQuestion(
                question="What four prices does a single candlestick represent?",
                options=[
                    "Open, High, Low, Close",
                    "Buy, Sell, Hold, Exit",
                    "P/E, ROE, Debt, Cash",
                    "Bid, Ask, Tax, Fee",
                ],
                correct_index=0,
                explanation="Each candlestick displays Open, High, Low, and Close (OHLC) for that interval.",
            ),
            QuizQuestion(
                question="What does trading volume measure?",
                options=[
                    "Number of shares traded in the period",
                    "Company annual profit",
                    "Brokerage fee",
                    "Dividend yield",
                ],
                correct_index=0,
                explanation="Volume counts the total shares traded during the selected timeframe.",
            ),
            QuizQuestion(
                question="Do historical chart patterns guarantee future returns?",
                options=[
                    "Yes, 100% of the time",
                    "No, they only describe past price action",
                    "Yes, on 15-minute charts",
                    "Only in bull markets",
                ],
                correct_index=1,
                explanation="Charts visualise historical price action and do not guarantee future performance.",
            ),
        ],
    ),
    # Module 3
    LessonDef(
        id="diversification-basics",
        module_id="m3-risk-management",
        title="Diversification Across Sectors",
        summary="Reducing single-stock and single-sector concentration risk.",
        body=(
            "Concentrating an entire portfolio in one stock or one sector exposes you to company-specific "
            "or sector-specific shocks. Diversification spreads capital across uncorrelated businesses.\n\n"
            "While diversification helps reduce unsystematic (company-specific) risk, it does not eliminate "
            "broad market risk or protect against losses during market-wide declines."
        ),
        estimated_minutes=4,
        quiz=[
            QuizQuestion(
                question="What risk does diversification primarily help reduce?",
                options=[
                    "Company-specific (unsystematic) risk",
                    "All market risk completely",
                    "Inflation",
                    "Income tax",
                ],
                correct_index=0,
                explanation="Diversification reduces company-specific risk, though market-wide risk remains.",
            ),
            QuizQuestion(
                question="Does diversification guarantee against losses?",
                options=[
                    "Yes",
                    "No, broad market declines can still affect diversified portfolios",
                    "Yes, if you hold 5 stocks",
                    "Only in paper trading",
                ],
                correct_index=1,
                explanation="Diversification cannot eliminate systematic market risk or guarantee against loss.",
            ),
            QuizQuestion(
                question="Holding 4 stocks all in the same sector provides:",
                options=[
                    "Full sector diversification",
                    "High sector concentration risk",
                    "Zero risk",
                    "Guaranteed dividends",
                ],
                correct_index=1,
                explanation="Stocks in the same sector often move together on sector news, creating concentration risk.",
            ),
        ],
    ),
    LessonDef(
        id="position-sizing",
        module_id="m3-risk-management",
        title="Position Sizing Basics",
        summary="Deciding how much capital to allocate to a single position.",
        body=(
            "Position sizing determines what percentage of your total portfolio goes into a single trade. "
            "Putting 50% of capital into one idea means a 20% drop in that stock costs 10% of the portfolio.\n\n"
            "Smaller, disciplined position sizes keep any single mistake survivable and help maintain "
            "emotional objectivity while learning."
        ),
        estimated_minutes=4,
        quiz=[
            QuizQuestion(
                question="Why is position sizing important for risk management?",
                options=[
                    "It limits how much a single position can impact your total portfolio",
                    "It increases brokerage",
                    "It guarantees every trade wins",
                    "It removes the need for a Demat account",
                ],
                correct_index=0,
                explanation="Position sizing caps the portfolio impact of any single adverse move.",
            ),
            QuizQuestion(
                question="If a position is 10% of your portfolio and drops 20%, what is the portfolio impact?",
                options=["-20%", "-2%", "-10%", "0%"],
                correct_index=1,
                explanation="10% × 20% = 2% impact on the total portfolio.",
            ),
            QuizQuestion(
                question="What is a common beginner mistake with position sizing?",
                options=[
                    "Allocating too much capital to a single high-conviction idea",
                    "Keeping cash reserves",
                    "Checking portfolio weights",
                    "Using limit orders",
                ],
                correct_index=0,
                explanation="Over-sizing a single position magnifies losses if the thesis is wrong.",
            ),
        ],
    ),
    LessonDef(
        id="stop-loss-concept",
        module_id="m3-risk-management",
        title="The Stop-Loss Concept",
        summary="Pre-defining your exit level when a trade thesis is invalidated.",
        body=(
            "A stop-loss is a pre-planned price level at which you decide to exit a losing position to "
            "cap downside. Defining this level before entering helps avoid emotional hesitation.\n\n"
            "Note that in real markets, overnight gaps or low liquidity can cause execution below a "
            "stop level (slippage), so position sizing remains essential."
        ),
        estimated_minutes=4,
        quiz=[
            QuizQuestion(
                question="What is the primary purpose of a stop-loss?",
                options=[
                    "To cap downside if a trade thesis is invalidated",
                    "To guarantee a profit",
                    "To avoid paying STT",
                    "To double position size",
                ],
                correct_index=0,
                explanation="A stop-loss pre-defines your exit to limit losses when a thesis fails.",
            ),
            QuizQuestion(
                question="When is the best time to decide your exit/invalidation level?",
                options=[
                    "Before entering the trade",
                    "After losing 40%",
                    "Never",
                    "Only on expiry day",
                ],
                correct_index=0,
                explanation="Planning your exit before entry removes emotional bias during price swings.",
            ),
            QuizQuestion(
                question="Can an overnight gap cause a stop-loss to fill below the trigger price?",
                options=[
                    "No, never",
                    "Yes, due to gap/slippage risk",
                    "Only on weekends",
                    "Only for limit orders",
                ],
                correct_index=1,
                explanation="Gaps and low liquidity can cause execution at a worse price than the stop level.",
            ),
        ],
    ),
    # Module 4
    LessonDef(
        id="planning-trade-and-journal",
        module_id="m4-paper-trading-practice",
        title="Planning a Trade & Keeping a Journal",
        summary="Writing down your thesis, strategy, and confidence before clicking buy.",
        body=(
            "Paper trading is most effective when treated like a structured lab. Before placing a simulated "
            "order, write down your thesis, strategy type, and confidence level in your Trade Journal.\n\n"
            "Recording your reasoning beforehand prevents hindsight bias later and builds repeatable "
            "decision-making habits without risking real capital."
        ),
        estimated_minutes=4,
        quiz=[
            QuizQuestion(
                question="Why should you record pre-trade notes before placing a simulated order?",
                options=[
                    "To prevent hindsight bias and evaluate your reasoning objectively",
                    "Because exchanges require it",
                    "To increase share prices",
                    "To bypass risk limits",
                ],
                correct_index=0,
                explanation="Pre-trade notes capture your actual reasoning before you know the outcome.",
            ),
            QuizQuestion(
                question="Does paper trading involve real money risk?",
                options=[
                    "Yes",
                    "No, it uses simulated virtual cash",
                    "Only on NSE",
                    "Only for sell orders",
                ],
                correct_index=1,
                explanation="Paper trading uses virtual cash so you can practise mechanics without financial loss.",
            ),
            QuizQuestion(
                question="What should a trade journal entry include?",
                options=[
                    "Thesis, strategy, confidence, and post-trade reflection",
                    "Only your password",
                    "Random ticker symbols",
                    "Guaranteed return targets",
                ],
                correct_index=0,
                explanation="Capturing thesis, strategy, confidence, and reflection helps you learn from each trade.",
            ),
        ],
    ),
    LessonDef(
        id="reviewing-wins-and-losses",
        module_id="m4-paper-trading-practice",
        title="Reviewing Wins & Losses Honestly",
        summary="Separating process quality from short-term trade outcomes.",
        body=(
            "A winning trade can still come from a poor process (like over-sizing), and a losing trade "
            "can come from a sound, disciplined process. Reviewing closed lots in Trading Analytics "
            "helps you examine win rate, realised P&L, and holding duration.\n\n"
            "Focus on whether you followed your plan rather than judging a single outcome."
        ),
        estimated_minutes=4,
        quiz=[
            QuizQuestion(
                question="Can a profitable trade still reflect a poor process?",
                options=[
                    "No, profit always means good process",
                    "Yes, e.g. taking excessive unhedged risk that happened to work once",
                    "Only in options",
                    "Never in paper trading",
                ],
                correct_index=1,
                explanation="Short-term luck can mask poor risk management; evaluate process separately.",
            ),
            QuizQuestion(
                question="What does FIFO matching in Trading Analytics show?",
                options=[
                    "Realised P&L and holding duration on closed lots",
                    "Future stock prices",
                    "Guaranteed annual returns",
                    "Brokerage refunds",
                ],
                correct_index=0,
                explanation="FIFO matching pairs sells with prior buys to compute realised P&L and holding duration.",
            ),
            QuizQuestion(
                question="Why is reviewing holding duration useful?",
                options=[
                    "It shows whether your actual holding period matches your intended strategy",
                    "It changes your tax band",
                    "It predicts tomorrow's open",
                    "It increases virtual cash",
                ],
                correct_index=0,
                explanation="Comparing actual holding duration to your plan reveals impatience or drift.",
            ),
        ],
    ),
    LessonDef(
        id="common-beginner-mistakes",
        module_id="m4-paper-trading-practice",
        title="Common Beginner Mistakes",
        summary="Avoiding overtrading, revenge trading, and ignoring data freshness.",
        body=(
            "Common pitfalls for beginners include overtrading out of boredom, averaging down blindly "
            "on losing positions, and ignoring whether market data is delayed or stale.\n\n"
            "Always check quote trust labels (Live, Cached, Historical replay) before acting, keep "
            "position sizes modest, and treat simulated results as educational practice."
        ),
        estimated_minutes=4,
        quiz=[
            QuizQuestion(
                question="Why should you check quote trust labels before making a decision?",
                options=[
                    "To know whether the price is live, cached, or historical replay",
                    "To change the stock's sector",
                    "To avoid using a broker",
                    "To guarantee a fill",
                ],
                correct_index=0,
                explanation="Trust labels tell you the freshness and source of the quote you are viewing.",
            ),
            QuizQuestion(
                question="What is 'revenge trading'?",
                options=[
                    "Impulsively placing larger trades right after a loss to win it back",
                    "Reviewing your journal calmly",
                    "Diversifying across sectors",
                    "Using a limit order",
                ],
                correct_index=0,
                explanation="Revenge trading is an emotional reaction to a loss that often compounds mistakes.",
            ),
            QuizQuestion(
                question="What is the safest way to build familiarity with order mechanics?",
                options=[
                    "Practising with small simulated orders and reviewing your journal",
                    "Borrowing money to trade",
                    "Ignoring risk limits",
                    "Following anonymous social media tips",
                ],
                correct_index=0,
                explanation="Structured paper-trading practice and journaling build discipline without financial risk.",
            ),
        ],
    ),
]

LESSONS_BY_ID: Dict[str, LessonDef] = {lesson.id: lesson for lesson in LESSONS}


def get_lesson(lesson_id: str) -> Optional[LessonDef]:
    return LESSONS_BY_ID.get(lesson_id)
