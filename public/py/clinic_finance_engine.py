import json
from datetime import datetime, timedelta
from collections import defaultdict


def parse_date(date_str: str) -> datetime:
    if not date_str:
        return datetime.now()
    clean = str(date_str).strip()[:10]
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(clean, fmt)
        except ValueError:
            continue
    return datetime.now()


def safe_float(val, default: float = 0.0) -> float:
    try:
        if val is None or val == "":
            return default
        return float(val)
    except (TypeError, ValueError):
        return default


def analyze_clinic_finances(payload_json: str) -> str:
    """
    محرك التحليلات المالية للعيادة بلغة بايثون:
    - يحسب الإيرادات والمصروفات وصافي الربح وهامش الربح.
    - يستثني زيارات (lab_radiology_only) من احتساب كشفيات المراجعين الجدد أو عرض 0 دينار.
    - يجمّع البيانات زمنياً حسب الفترة المختارة (30d, 90d, 6m, 1y, custom).
    """
    data = json.loads(payload_json)
    visits = data.get("visits", [])
    expenses = data.get("expenses", [])
    preset = data.get("preset", "30d")
    start_str = data.get("startDate")
    end_str = data.get("endDate")
    default_fee = safe_float(data.get("consultationFee"), 25000.0)

    now = datetime.now()
    end_dt = parse_date(end_str) if end_str else now

    if preset == "30d":
        start_dt = end_dt - timedelta(days=30)
        period_label = "آخر 30 يوماً"
        bucket_mode = "day"
    elif preset == "90d":
        start_dt = end_dt - timedelta(days=90)
        period_label = "آخر 90 يوماً"
        bucket_mode = "week"
    elif preset == "6m":
        start_dt = end_dt - timedelta(days=180)
        period_label = "آخر 6 أشهر"
        bucket_mode = "month"
    elif preset == "1y":
        start_dt = end_dt - timedelta(days=365)
        period_label = "سنة كاملة (12 شهراً)"
        bucket_mode = "month"
    else:
        start_dt = parse_date(start_str) if start_str else (end_dt - timedelta(days=30))
        if start_dt.date() > end_dt.date():
            start_dt, end_dt = end_dt, start_dt
        period_label = f"من {start_dt.strftime('%Y-%m-%d')} إلى {end_dt.strftime('%Y-%m-%d')}"
        span_days = max(1, (end_dt - start_dt).days)
        bucket_mode = "day" if span_days <= 45 else ("week" if span_days <= 120 else "month")

    def bucket_key(dt: datetime) -> str:
        if bucket_mode == "day":
            return dt.strftime("%m-%d")
        if bucket_mode == "week":
            week_start = dt - timedelta(days=dt.weekday())
            return week_start.strftime("%m-%d")
        return dt.strftime("%Y-%m")

    buckets = defaultdict(lambda: {"revenue": 0.0, "expenses": 0.0, "patientsCount": 0})
    procedure_stats = defaultdict(lambda: {"count": 0, "revenue": 0.0})

    total_revenue = 0.0
    total_consultations = 0
    total_procedures = 0

    for v in visits:
        status = v.get("status", "")
        if status in ("cancelled", "no_show"):
            continue

        v_dt = parse_date(v.get("visitDate", ""))
        if not (start_dt.date() <= v_dt.date() <= end_dt.date()):
            continue

        visit_kind = v.get("visitKind", "consultation")
        procedures = v.get("procedures") or []

        proc_rev = 0.0
        for p in procedures:
            p_fee = safe_float(p.get("fee"), 0.0)
            proc_rev += p_fee
            total_procedures += 1
            p_name = p.get("name") or "إجراء طبي"
            procedure_stats[p_name]["count"] += 1
            procedure_stats[p_name]["revenue"] += p_fee

        if visit_kind == "lab_radiology_only":
            visit_rev = proc_rev
            is_countable_patient = False
        else:
            raw_fee = v.get("feeCharged")
            if raw_fee is not None:
                consult_rev = safe_float(raw_fee, 0.0)
            else:
                consult_rev = default_fee if visit_kind == "consultation" else 0.0
            visit_rev = consult_rev + proc_rev
            is_countable_patient = True
            total_consultations += 1

        total_revenue += visit_rev
        b_key = bucket_key(v_dt)
        buckets[b_key]["revenue"] += visit_rev
        if is_countable_patient:
            buckets[b_key]["patientsCount"] += 1

    total_expenses = 0.0
    for exp in expenses:
        e_dt = parse_date(exp.get("date", ""))
        if not (start_dt.date() <= e_dt.date() <= end_dt.date()):
            continue
        amt = safe_float(exp.get("amount"), 0.0)
        total_expenses += amt
        b_key = bucket_key(e_dt)
        buckets[b_key]["expenses"] += amt

    net_profit = total_revenue - total_expenses
    profit_margin = round((net_profit / total_revenue) * 100, 1) if total_revenue > 0 else 0.0
    avg_rev = round(total_revenue / total_consultations, 0) if total_consultations > 0 else 0.0

    series = []
    for k in sorted(buckets.keys()):
        rev = round(buckets[k]["revenue"], 0)
        exp = round(buckets[k]["expenses"], 0)
        series.append({
            "dateLabel": k,
            "revenue": rev,
            "expenses": exp,
            "netProfit": rev - exp,
            "patientsCount": buckets[k]["patientsCount"],
        })

    top_procedures = sorted(
        [
            {"name": name, "count": stats["count"], "revenue": round(stats["revenue"], 0)}
            for name, stats in procedure_stats.items()
        ],
        key=lambda x: x["revenue"],
        reverse=True,
    )[:6]

    result = {
        "periodLabel": period_label,
        "totalRevenue": round(total_revenue, 0),
        "totalExpenses": round(total_expenses, 0),
        "netProfit": round(net_profit, 0),
        "profitMarginPercent": profit_margin,
        "totalConsultationsCount": total_consultations,
        "totalProceduresCount": total_procedures,
        "averageRevenuePerPatient": avg_rev,
        "series": series,
        "topProcedures": top_procedures,
        "generatedByEngine": "python_pyodide",
    }
    return json.dumps(result, ensure_ascii=False)
