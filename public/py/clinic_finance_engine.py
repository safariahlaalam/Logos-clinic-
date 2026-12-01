# public/py/clinic_finance_engine.py
import json
from datetime import datetime, timedelta

def analyze_clinic_finance(records_json: str, expenses_json: str, days_window: int = 30) -> str:
    records = json.loads(records_json)
    expenses = json.loads(expenses_json)
    cutoff = datetime.now() - timedelta(days=days_window)

    filtered_rev = []
    for r in records:
        dt = datetime.fromisoformat(r["date"][:10])
        if dt >= cutoff and not r.get("isLabReturnOnly", False):
            filtered_rev.append(r)

    total_revenue = sum(float(r.get("paidAmount", 0)) for r in filtered_rev)
    pending_installments = sum(
        max(0.0, float(r.get("totalAgreedFee", 0)) - float(r.get("paidAmount", 0)))
        for r in filtered_rev
    )
    total_patients = len(filtered_rev)
    total_expenses = sum(
        float(e.get("amount", 0))
        for e in expenses
        if datetime.fromisoformat(e["date"][:10]) >= cutoff
    )
    net_profit = total_revenue - total_expenses
    arpu = round(total_revenue / total_patients, 0) if total_patients > 0 else 0

    # توقع إيرادات 30 يوم قادمة بناءً على المعدل اليومي المرجح
    daily_avg = total_revenue / max(1, days_window)
    projected_30d = round(daily_avg * 30, 0)

    return json.dumps({
        "totalRevenue": total_revenue,
        "totalExpenses": total_expenses,
        "netProfit": net_profit,
        "totalPatients": total_patients,
        "arpu": arpu,
        "pendingInstallments": pending_installments,
        "projected30dRevenue": projected_30d,
    })
