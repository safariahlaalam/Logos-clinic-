"""
LOGOS Clinic — Finance Analytics Engine (Python 3 / Pyodide compatible).
Computes clinic P&L summaries, category breakdowns, cashflow series, and linear forecasts.
"""

from __future__ import annotations

import json
from collections import defaultdict
from typing import Any, Dict, List


def _to_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def calculate_financial_summary(transactions: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Compute core revenue, expense, margin, and monthly cashflow metrics."""
    total_revenue = 0.0
    total_expenses = 0.0
    total_collected = 0.0
    total_pending = 0.0
    income_count = 0

    revenue_by_category: Dict[str, float] = defaultdict(float)
    expense_by_category: Dict[str, float] = defaultdict(float)
    payment_methods: Dict[str, float] = defaultdict(float)
    monthly_series: Dict[str, Dict[str, float]] = defaultdict(
        lambda: {"revenue": 0.0, "expenses": 0.0, "net": 0.0}
    )

    for tx in transactions:
        kind = str(tx.get("type", tx.get("kind", "income"))).strip().lower()
        amount = abs(_to_float(tx.get("amount", 0.0)))
        paid_amount = _to_float(tx.get("paidAmount", tx.get("paid_amount", amount)))
        category = str(tx.get("category", "General")).strip() or "General"
        method = str(tx.get("paymentMethod", tx.get("payment_method", "cash"))).strip().lower()
        date_str = str(tx.get("date", tx.get("createdAt", "")))
        month_key = date_str[:7] if len(date_str) >= 7 else "unknown"

        if kind in ("expense", "cost", "payout", "supplier"):
            total_expenses += amount
            expense_by_category[category] += amount
            monthly_series[month_key]["expenses"] += amount
            monthly_series[month_key]["net"] -= amount
        else:
            income_count += 1
            total_revenue += amount
            collected = min(amount, max(0.0, paid_amount))
            total_collected += collected
            total_pending += max(0.0, amount - collected)
            revenue_by_category[category] += amount
            payment_methods[method] += collected
            monthly_series[month_key]["revenue"] += amount
            monthly_series[month_key]["net"] += amount

    net_profit = total_revenue - total_expenses
    profit_margin_pct = (net_profit / total_revenue * 100.0) if total_revenue > 0 else 0.0
    collection_rate_pct = (total_collected / total_revenue * 100.0) if total_revenue > 0 else 0.0
    avg_visit_value = (total_revenue / income_count) if income_count > 0 else 0.0

    ordered_months = [
        {
            "month": month,
            "revenue": round(vals["revenue"], 2),
            "expenses": round(vals["expenses"], 2),
            "net": round(vals["net"], 2),
        }
        for month, vals in sorted(monthly_series.items())
    ]

    return {
        "totalRevenue": round(total_revenue, 2),
        "totalExpenses": round(total_expenses, 2),
        "netProfit": round(net_profit, 2),
        "profitMarginPct": round(profit_margin_pct, 2),
        "totalCollected": round(total_collected, 2),
        "totalPending": round(total_pending, 2),
        "collectionRatePct": round(collection_rate_pct, 2),
        "avgVisitValue": round(avg_visit_value, 2),
        "incomeCount": income_count,
        "revenueByCategory": {k: round(v, 2) for k, v in revenue_by_category.items()},
        "expenseByCategory": {k: round(v, 2) for k, v in expense_by_category.items()},
        "paymentMethods": {k: round(v, 2) for k, v in payment_methods.items()},
        "monthlySeries": ordered_months,
        "forecast": forecast_monthly_revenue([m["revenue"] for m in ordered_months], months_ahead=3),
    }


def forecast_monthly_revenue(monthly_revenues: List[float], months_ahead: int = 3) -> List[float]:
    """Simple least-squares linear trend forecast clamped to non-negative values."""
    n = len(monthly_revenues)
    if n == 0 or months_ahead <= 0:
        return []
    if n == 1:
        return [round(max(0.0, monthly_revenues[0]), 2)] * months_ahead

    x_mean = (n - 1) / 2.0
    y_mean = sum(monthly_revenues) / n
    denom = sum((i - x_mean) ** 2 for i in range(n))
    slope = (
        sum((i - x_mean) * (monthly_revenues[i] - y_mean) for i in range(n)) / denom
        if denom > 0
        else 0.0
    )
    intercept = y_mean - slope * x_mean

    return [
        round(max(0.0, intercept + slope * (n + step)), 2)
        for step in range(months_ahead)
    ]


def run_finance_engine(payload_json: str) -> str:
    """JSON entrypoint for Pyodide / JS bridge calls."""
    payload = json.loads(payload_json or "{}")
    transactions = payload if isinstance(payload, list) else payload.get("transactions", [])
    result = calculate_financial_summary(transactions)
    return json.dumps(result, ensure_ascii=False)
