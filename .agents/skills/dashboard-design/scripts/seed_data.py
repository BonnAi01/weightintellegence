#!/usr/bin/env python3
"""Deterministic realistic data generator for dashboard mock data.

Usage:
  python3 seed_data.py crm --rows 12 --seed 7 --out mocks/crm.json
  python3 seed_data.py ai --json

Domains: crm, analytics, ai, financial, operations.
Guarantees (tested): stage <-> probability bands, segment <-> value correlation,
activity recency correlation, cost <-> tokens correlation, cashflow balance identity.
"""

import argparse
import json
import random
import sys
from datetime import datetime, timedelta, timezone

NAMES = ["Dana Whitfield", "Jordan Li", "Ravi Okafor", "Sofia Almeida", "Priya Raman", "Marcus Chen",
         "Elena Petrova", "Tomás Ferreira", "Amara Nwosu", "Yuki Tanaka", "Noah Bergström", "Leila Haddad",
         "Grace Kim", "Dmitri Volkov", "Chiara Rossi", "Omar Farouk"]
COMPANY_A = ["Northwind", "Meridian", "Harborline", "Pinewood", "Kestrel", "Auric", "Braddock", "Solstice",
             "Lantern", "Copperfield", "Ironvale", "Bluefin", "Cinder", "Halcyon", "Juniper", "Onyx",
             "Peregrine", "Quarry", "Redwood", "Saltbox"]
COMPANY_B = ["Cloud", "Analytics", "Group", "Labs", "Health", "Logistics", "Payments", "Energy", "Retail",
             "Media", "Manufacturing", "Systems", "Works", "Digital", "Freight", "Data"]
SEGMENTS = ["Enterprise", "Mid-market", "SMB"]
STAGES = ["Discovery", "Demo", "Proposal", "Negotiation", "Closed Won", "Closed Lost"]
STAGE_BANDS = {"Discovery": (10, 25), "Demo": (30, 45), "Proposal": (50, 70),
               "Negotiation": (75, 90), "Closed Won": (100, 100), "Closed Lost": (0, 0)}
TAGS = ["expansion", "renewal", "inbound", "outbound", "partner", "at-risk", "referral", "strategic"]
METRICS = [("MRR", 105000, 0.016), ("Active accounts", 1180, 0.006), ("Weekly signups", 940, 0.01), ("Churn rate", 2.1, -0.01)]
AI_MODELS = ["gpt-5.2", "claude-4.5-sonnet", "gemini-3-pro", "llama-4-70b"]
AI_STATUS = ["running", "idle", "waiting-approval", "failed", "paused"]
TOOLS = ["search", "browser", "code-exec", "sql", "email", "http"]
SERVICES = ["api-gateway", "billing-worker", "auth-service", "search-indexer", "web-app", "event-stream", "notifier"]
REGIONS = ["us-east-1", "us-west-2", "eu-west-1", "ap-southeast-1"]
ENVIRONMENTS = ["production", "staging"]
CRYPTO_TOKENS = [
    ("SOL", "Solana", 9, 148.2), ("USDC", "USD Coin", 6, 1.0), ("USDT", "Tether", 6, 1.0),
    ("JUP", "Jupiter", 6, 0.86), ("RAY", "Raydium", 6, 2.41), ("BONK", "Bonk", 5, 0.0000235),
    ("JTO", "Jito", 9, 2.94), ("PYTH", "Pyth Network", 6, 0.31),
]
CRYPTO_PROTOCOLS = ["Marinade", "Jupiter Lend", "Kamino", "Orca", "Raydium", "Drift"]
BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
TX_TYPES = ["swap", "transfer", "stake", "unstake", "claim", "add_liquidity", "remove_liquidity"]


def _rng(seed):
    return random.Random(seed)


def _iso(dt):
    return dt.replace(microsecond=0).isoformat()


def _pick(rng, values):
    return values[rng.randrange(len(values))]


def generate_crm(rows=12, seed=7):
    rng = _rng(seed)
    now = datetime(2026, 9, 19, 12, 0, tzinfo=timezone.utc)
    companies, used = [], set()
    for i in range(rows):
        while True:
            name = f"{_pick(rng, COMPANY_A)} {_pick(rng, COMPANY_B)}"
            if name not in used:
                used.add(name)
                break
        segment = _pick(rng, SEGMENTS)
        stage = _pick(rng, STAGES)
        prob_lo, prob_hi = STAGE_BANDS[stage]
        probability = rng.randint(prob_lo, prob_hi) if prob_hi > prob_lo else prob_hi
        deal_lo, deal_hi = {"Enterprise": (2, 5), "Mid-market": (1, 3), "SMB": (0, 2)}[segment]
        open_deals = rng.randint(deal_lo, deal_hi)
        per_deal = {"Enterprise": (90000, 180000), "Mid-market": (35000, 95000), "SMB": (6000, 32000)}[segment]
        pipeline = sum(rng.randint(*per_deal) for _ in range(open_deals))
        weight = probability / 100 if stage not in ("Closed Lost",) else 0
        days_ago = max(0, int((100 - probability) / 12) + rng.randint(0, 11) - (4 if stage != "Closed Lost" else 0))
        last_activity = now - timedelta(days=days_ago, hours=rng.randint(0, 20))
        companies.append({
            "id": f"cmp_{i + 1:03d}",
            "name": name,
            "domain": name.lower().replace(" ", "").replace("&", "") + ".com",
            "segment": segment,
            "owner": _pick(rng, NAMES),
            "stage": stage,
            "open_deals": open_deals,
            "pipeline_value": pipeline,
            "weighted_value": int(pipeline * weight),
            "probability": probability,
            "tags": sorted(rng.sample(TAGS, rng.randint(1, 3))),
            "last_activity_at": _iso(last_activity),
            "created_at": _iso(now - timedelta(days=rng.randint(60, 900))),
        })
    companies.sort(key=lambda c: (-c["probability"], c["name"]))
    return {"domain": "crm", "generated_at": _iso(now), "seed": seed, "companies": companies}


def generate_analytics(rows=12, seed=7):
    rng = _rng(seed)
    now = datetime(2026, 9, 19, tzinfo=timezone.utc)
    series, kpis = [], []
    for label, base, weekly in METRICS:
        points, value = [], float(base)
        for week in range(rows):
            value *= 1 + weekly + rng.uniform(-0.015, 0.015)
            if week == 4:
                value *= 0.982
            if week == 8:
                value *= 1.041
            points.append({"week": _iso(now - timedelta(weeks=rows - week - 1)), "value": round(value, 1)})
        previous = points[0]["value"]
        current = points[-1]["value"]
        change = round((current - previous) / previous * 100, 1)
        series.append({"metric": label, "unit": "%" if "rate" in label.lower() else ("usd" if label == "MRR" else "count"), "points": points})
        kpis.append({"metric": label, "current": round(current, 1), "previous": round(previous, 1), "change_pct": change, "period": f"last {rows} weeks"})
    breakdown = []
    total = sum(k["current"] for k in kpis if k["metric"] == "MRR") or 100000
    shares = [0.42, 0.27, 0.19, 0.12]
    labels = ["Self-serve", "Sales-led", "Partner", "Expansion"]
    for label, share in zip(labels, shares):
        change = round(rng.uniform(-6, 22), 1)
        breakdown.append({"segment": label, "value": round(total * share), "share_pct": int(share * 100), "change_pct": change})
    return {"domain": "analytics", "generated_at": _iso(now), "seed": seed, "series": series, "kpis": kpis, "breakdown": breakdown}


def generate_ai(rows=8, seed=7):
    rng = _rng(seed)
    now = datetime(2026, 9, 19, tzinfo=timezone.utc)
    price_in, price_out = 3.0 / 1_000_000, 15.0 / 1_000_000
    agents = []
    for i in range(rows):
        tokens_in = rng.randint(180_000, 2_400_000)
        tokens_out = int(tokens_in * rng.uniform(0.18, 0.42))
        cost = round(tokens_in * price_in + tokens_out * price_out, 2)
        runs = rng.randint(40, 900)
        failed = int(runs * rng.uniform(0.005, 0.06))
        agents.append({
            "id": f"agt_{i + 1:03d}",
            "name": f"{_pick(rng, COMPANY_A)} {_pick(rng, ['Ops', 'Research', 'Support', 'Growth', 'Data'])} Agent",
            "status": _pick(rng, AI_STATUS),
            "model": _pick(rng, AI_MODELS),
            "runs": runs,
            "failed_runs": failed,
            "success_rate": round((runs - failed) / runs * 100, 1),
            "tokens_in": tokens_in,
            "tokens_out": tokens_out,
            "cost_usd": cost,
            "latency_p50_ms": rng.randint(700, 2600),
            "latency_p95_ms": rng.randint(2600, 9000),
            "tools": sorted(rng.sample(TOOLS, rng.randint(1, 3))),
            "last_run_at": _iso(now - timedelta(minutes=rng.randint(2, 1440))),
        })
    agents.sort(key=lambda a: -a["cost_usd"])
    return {"domain": "ai", "generated_at": _iso(now), "seed": seed, "agents": agents}


def generate_financial(rows=12, seed=7):
    rng = _rng(seed)
    now = datetime(2026, 9, 19, tzinfo=timezone.utc)
    balance = 1_240_000
    cashflow, accounts = [], []
    for i in range(rows):
        inflow = rng.randint(180_000, 420_000)
        outflow = rng.randint(120_000, 380_000)
        balance = balance + inflow - outflow
        cashflow.append({"date": _iso(now - timedelta(days=(rows - i) * 7)), "inflow": inflow, "outflow": outflow, "balance": balance})
    for i in range(6):
        bal = rng.randint(40_000, 900_000)
        accounts.append({"id": f"acct_{i + 1:02d}", "name": f"{_pick(rng, COMPANY_A)} {_pick(rng, ['Operating', 'Reserve', 'Payroll', 'Tax', 'Escrow', 'Growth'])}",
                         "type": _pick(rng, ["checking", "savings", "credit"]), "currency": "USD", "balance": bal,
                         "last_reconciled_at": _iso(now - timedelta(days=rng.randint(0, 14)))})
    transactions = []
    for i in range(rows * 2):
        amount = rng.randint(450, 96_000)
        direction = rng.choice([1, -1])
        transactions.append({
            "id": f"txn_{i + 1:04d}",
            "date": _iso(now - timedelta(days=rng.randint(0, 30))),
            "counterparty": f"{_pick(rng, COMPANY_A)} {_pick(rng, COMPANY_B)}",
            "category": _pick(rng, ["Payroll", "Cloud infra", "Marketing", "Professional services", "Revenue", "Taxes"]),
            "amount": amount * direction,
            "currency": "USD",
            "status": _pick(rng, ["cleared", "cleared", "cleared", "pending"]),
            "reference": f"INV-{rng.randint(1000, 9999)}",
        })
    transactions.sort(key=lambda t: t["date"], reverse=True)
    actual = sum(p["inflow"] for p in cashflow)
    plan = int(actual * rng.uniform(1.0, 1.16))
    return {"domain": "financial", "generated_at": _iso(now), "seed": seed, "accounts": accounts, "cashflow": cashflow,
            "transactions": transactions,
            "period": {"name": "Q3 2026", "actual_revenue": actual, "plan_revenue": plan,
                       "variance_pct": round((actual - plan) / plan * 100, 1)}}


def _base58(rng, length=44):
    return "".join(rng.choice(BASE58) for _ in range(length))


def _round_price(value):
    if value >= 1:
        return round(value, 2)
    return float(f"{value:.8g}")


def generate_crypto(rows=12, seed=7):
    rng = _rng(seed)
    now = datetime(2026, 9, 19, 12, 0, tzinfo=timezone.utc)
    wallet = {
        "address": _base58(rng),
        "display_name": "Main wallet",
        "network": "mainnet-beta",
        "status": "connected",
        "balance_sol": 0.0,
    }
    token_count = min(max(3, rows // 2), len(CRYPTO_TOKENS))
    selected = CRYPTO_TOKENS[:token_count]
    trend = rng.uniform(-0.09, 0.14)
    tokens, total = [], 0.0
    for symbol, name, decimals, base_price in selected:
        price = _round_price(base_price * (1 + trend * rng.uniform(0.4, 1.3) + rng.uniform(-0.01, 0.01)))
        if symbol in ("USDC", "USDT"):
            price = round(1.0 + rng.uniform(-0.0012, 0.0012), 4)
        balance = {
            "SOL": rng.uniform(4, 320), "USDC": rng.uniform(400, 48000), "USDT": rng.uniform(200, 26000),
            "JUP": rng.uniform(500, 22000), "RAY": rng.uniform(300, 9000), "BONK": rng.uniform(1e6, 9e7),
            "JTO": rng.uniform(40, 3200), "PYTH": rng.uniform(200, 12000),
        }[symbol] * rng.uniform(0.85, 1.15)
        balance = round(balance, decimals if decimals <= 6 else 4)
        value = round(balance * price, 2)
        total += value
        change = round(trend * 100 * rng.uniform(0.3, 1.6) + rng.uniform(-3.5, 3.5), 1)
        if symbol in ("USDC", "USDT"):
            change = round(rng.uniform(-0.05, 0.05), 2)
        tokens.append({
            "symbol": symbol, "name": name, "mint": _base58(rng), "decimals": decimals,
            "balance": balance, "price": price, "value": value, "change_24h": change,
        })
    tokens.sort(key=lambda t: -t["value"])
    token_total = sum(t["value"] for t in tokens)
    sol_price = next((t["price"] for t in tokens if t["symbol"] == "SOL"), 148.2)
    wallet["balance_sol"] = round(max(0.0, rng.uniform(5, 90)), 4)
    wallet["balance_usd"] = round(token_total + wallet["balance_sol"] * sol_price, 2)
    for token in tokens:
        token["allocation_pct"] = round(token["value"] / token_total * 100, 1) if token_total else 0.0
    if tokens:
        drift = round(100 - sum(t["allocation_pct"] for t in tokens), 1)
        tokens[0]["allocation_pct"] = round(tokens[0]["allocation_pct"] + drift, 1)

    portfolio_series, value = [], wallet["balance_usd"] * rng.uniform(0.86, 0.94)
    for i in range(max(14, rows * 2)):
        value *= 1 + rng.uniform(-0.022, 0.026)
        if i % 9 == 4:
            value *= 1.035
        portfolio_series.append({"date": _iso(now - timedelta(days=(max(14, rows * 2) - i))), "value": round(value, 2)})

    positions = []
    for i in range(min(6, max(2, rows // 3))):
        protocol = _pick(rng, CRYPTO_PROTOCOLS)
        token = _pick(rng, tokens)
        quantity = round(token["balance"] * rng.uniform(0.05, 0.45), 4)
        pos_value = round(quantity * token["price"], 2)
        apy = round(rng.uniform(1.2, 18.5), 2) if protocol != "Drift" else round(rng.uniform(8, 42), 2)
        pnl = round(pos_value * (token["change_24h"] / 100) * rng.uniform(0.6, 2.4), 2)
        positions.append({
            "protocol": protocol, "asset": token["symbol"], "quantity": quantity, "value": pos_value,
            "apy": apy, "pnl": pnl,
            "risk": "high" if apy > 25 else ("medium" if apy > 10 else "low"),
        })
    positions.sort(key=lambda p: -p["value"])

    transactions = []
    failed = 0
    for i in range(rows * 2):
        status = rng.choice(["finalized", "finalized", "finalized", "confirming", "finalized", "dropped", "finalized"])
        if status == "dropped":
            failed += 1
        token = _pick(rng, tokens)
        amount = round(token["balance"] * rng.uniform(0.01, 0.2), 6)
        tx_type = _pick(rng, TX_TYPES)
        sender = wallet["address"]
        receiver = _base58(rng)
        if tx_type == "transfer" and rng.random() < 0.4:
            sender, receiver = receiver, sender
        fee_lamports = 5000 + (rng.randint(0, 9) * 1500 if status != "dropped" else 0)
        transactions.append({
            "signature": _base58(rng, 64),
            "type": tx_type,
            "status": status,
            "timestamp": _iso(now - timedelta(minutes=rng.randint(1, 60 * 72))),
            "amount": amount,
            "amount_usd": round(amount * token["price"], 2),
            "asset": token["symbol"],
            "fee_lamports": fee_lamports,
            "sender": sender,
            "receiver": receiver,
            "confirmation_state": {"finalized": "finalized", "confirming": "confirming", "dropped": "dropped"}[status],
            "reason": None if status != "dropped" else _pick(rng, ["Blockhash not found", "Slippage exceeded", "Fee too low"]),
        })
    transactions.sort(key=lambda t: t["timestamp"], reverse=True)

    network = {
        "status": "degraded" if failed >= 3 else "healthy",
        "tps": rng.randint(1800, 4200),
        "slot": rng.randint(298_000_000, 302_000_000),
        "commitment": "confirmed",
        "dropped_recent": failed,
    }
    return {"domain": "crypto", "generated_at": _iso(now), "seed": seed, "wallet": wallet, "tokens": tokens,
            "portfolio_series": portfolio_series, "positions": positions, "transactions": transactions, "network": network}


def generate_operations(rows=10, seed=7):
    rng = _rng(seed)
    now = datetime(2026, 9, 19, tzinfo=timezone.utc)
    services, incidents = [], []
    for i in range(rows):
        status = _pick(rng, ["operational", "operational", "operational", "degraded", "partial-outage"])
        severity = {"operational": "none", "degraded": "sev3", "partial-outage": "sev2"}[status]
        services.append({
            "id": f"svc_{i + 1:02d}",
            "name": _pick(rng, SERVICES),
            "region": _pick(rng, REGIONS),
            "environment": _pick(rng, ENVIRONMENTS),
            "status": status,
            "severity": severity,
            "owner": _pick(rng, NAMES),
            "latency_p95_ms": rng.randint(80, 1200),
            "error_rate_pct": round(rng.uniform(0.0, 2.4) if status != "operational" else rng.uniform(0.0, 0.4), 2),
            "last_event_at": _iso(now - timedelta(minutes=rng.randint(1, 720))),
        })
    for i in range(max(2, rows // 3)):
        started = now - timedelta(hours=rng.randint(1, 96))
        resolved = rng.random() < 0.6
        incidents.append({
            "id": f"inc_{i + 1:02d}",
            "service": _pick(rng, SERVICES),
            "severity": _pick(rng, ["sev1", "sev2", "sev3"]),
            "state": "resolved" if resolved else _pick(rng, ["investigating", "identified", "monitoring"]),
            "started_at": _iso(started),
            "resolved_at": _iso(started + timedelta(hours=rng.randint(1, 30))) if resolved else None,
            "acknowledged_by": _pick(rng, NAMES) if rng.random() < 0.8 else None,
        })
    return {"domain": "operations", "generated_at": _iso(now), "seed": seed, "services": services, "incidents": incidents}


GENERATORS = {"crm": generate_crm, "analytics": generate_analytics, "ai": generate_ai,
              "financial": generate_financial, "operations": generate_operations, "crypto": generate_crypto}


def generate(domain, rows=12, seed=7):
    if domain not in GENERATORS:
        raise ValueError(f"unknown domain: {domain} (choose from {', '.join(GENERATORS)})")
    return GENERATORS[domain](rows=rows, seed=seed)


def main():
    parser = argparse.ArgumentParser(description="Generate deterministic, correlated mock data for dashboards.")
    parser.add_argument("domain", choices=sorted(GENERATORS))
    parser.add_argument("--rows", type=int, default=12)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--out", help="Write JSON to this path")
    parser.add_argument("--json", action="store_true", dest="as_json")
    args = parser.parse_args()

    data = generate(args.domain, rows=args.rows, seed=args.seed)
    if args.out:
        from pathlib import Path
        Path(args.out).write_text(json.dumps(data, indent=2), encoding="utf-8")
        print(f"wrote {args.out} ({args.domain}, seed {args.seed})")
    if args.as_json or not args.out:
        if args.as_json:
            print(json.dumps(data, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
