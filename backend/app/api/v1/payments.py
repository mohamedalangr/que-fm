import hashlib
import hmac
import logging
import os
import uuid
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.services import firebase_user_store
from app.services.firebase_user_store import FirebaseUser

logger = logging.getLogger("voxa.payments")

router = APIRouter(prefix="/payments", tags=["Payments"])

COIN_PACKS = [
    {
        "id": "coins_100",
        "title": "100 Flame Coins",
        "coins": 100,
        "amount_egp": 49,
        "amount_cents": 4900,
        "badge": "Starter",
    },
    {
        "id": "coins_600",
        "title": "600 Flame Coins",
        "coins": 600,
        "amount_egp": 249,
        "amount_cents": 24900,
        "badge": "Popular",
    },
    {
        "id": "coins_1500",
        "title": "1,500 Flame Coins",
        "coins": 1500,
        "amount_egp": 499,
        "amount_cents": 49900,
        "badge": "Best Value",
    },
    {
        "id": "pro_monthly",
        "title": "Que.fm Pro (1 Month)",
        "coins": 300,
        "amount_egp": 149,
        "amount_cents": 14900,
        "badge": "VIP",
    },
    {
        "id": "verified_fasttrack",
        "title": "Verified Creator Badge (Fast-Track)",
        "coins": 100,
        "amount_egp": 199,
        "amount_cents": 19900,
        "badge": "Verified ✓",
    },
]

PACK_BY_ID = {p["id"]: p for p in COIN_PACKS}
_PROCESSED_TX_IDS: set[str] = set()


class PaymobCheckoutRequest(BaseModel):
    pack_id: str


@router.get("/packs")
async def list_payment_packs() -> dict[str, Any]:
    return {
        "currency": "EGP",
        "provider": "paymob",
        "packs": COIN_PACKS,
    }


@router.post("/paymob/checkout")
async def create_paymob_checkout(
    payload: PaymobCheckoutRequest,
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> dict[str, Any]:
    pack = PACK_BY_ID.get(payload.pack_id)
    if not pack:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid pack.")

    api_key = os.getenv("PAYMOB_API_KEY", "").strip()
    integration_id = os.getenv("PAYMOB_INTEGRATION_ID", "").strip()
    iframe_id = os.getenv("PAYMOB_IFRAME_ID", "").strip()

    if not api_key or not integration_id or not iframe_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Paymob is not configured yet. Set PAYMOB_API_KEY, PAYMOB_INTEGRATION_ID, and PAYMOB_IFRAME_ID in backend env.",
        )

    merchant_order_id = f"{current_user.id}:{pack['id']}:{uuid.uuid4().hex[:8]}"
    async with httpx.AsyncClient(timeout=15.0) as client:
        auth_res = await client.post(
            "https://accept.paymob.com/api/auth/tokens",
            json={"api_key": api_key},
        )
        if auth_res.status_code >= 400:
            raise HTTPException(status_code=502, detail="Paymob auth failed.")
        token = auth_res.json().get("token")

        order_res = await client.post(
            "https://accept.paymob.com/api/ecommerce/orders",
            json={
                "auth_token": token,
                "delivery_needed": "false",
                "amount_cents": str(pack["amount_cents"]),
                "currency": "EGP",
                "merchant_order_id": merchant_order_id,
                "items": [
                    {
                        "name": pack["title"],
                        "amount_cents": str(pack["amount_cents"]),
                        "description": pack["title"],
                        "quantity": "1",
                    }
                ],
            },
        )
        if order_res.status_code >= 400:
            raise HTTPException(status_code=502, detail="Paymob order creation failed.")
        order_id = order_res.json().get("id")

        pay_key_res = await client.post(
            "https://accept.paymob.com/api/acceptance/payment_keys",
            json={
                "auth_token": token,
                "amount_cents": str(pack["amount_cents"]),
                "expiration": 3600,
                "order_id": order_id,
                "billing_data": {
                    "apartment": "NA",
                    "email": getattr(current_user, "email", None) or "user@que.fm",
                    "floor": "NA",
                    "first_name": getattr(current_user, "display_name", None) or current_user.username,
                    "street": "NA",
                    "building": "NA",
                    "phone_number": "+201000000000",
                    "shipping_method": "NA",
                    "postal_code": "NA",
                    "city": "Cairo",
                    "country": "EG",
                    "last_name": current_user.username,
                    "state": "Cairo",
                },
                "currency": "EGP",
                "integration_id": int(integration_id),
            },
        )
        if pay_key_res.status_code >= 400:
            raise HTTPException(status_code=502, detail="Paymob payment key failed.")
        payment_token = pay_key_res.json().get("token")

    checkout_url = f"https://accept.paymob.com/api/acceptance/iframes/{iframe_id}?payment_token={payment_token}"
    return {"checkout_url": checkout_url, "pack": pack}


@router.post("/paymob/webhook")
async def paymob_webhook(
    request: Request,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    body = await request.json()
    obj = body.get("obj") if isinstance(body, dict) else None
    if not isinstance(obj, dict):
        return {"received": True, "processed": False}

    hmac_secret = os.getenv("PAYMOB_HMAC_SECRET", "").strip()
    if not hmac_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PAYMOB_HMAC_SECRET is not configured.",
        )

    received_hmac = request.query_params.get("hmac", "")
    fields = [
        str(obj.get("amount_cents", "")),
        str(obj.get("created_at", "")),
        str(obj.get("currency", "")),
        str(obj.get("error_occured", "")).lower(),
        str(obj.get("has_parent_transaction", "")).lower(),
        str(obj.get("id", "")),
        str(obj.get("integration_id", "")),
        str(obj.get("is_3d_secure", "")).lower(),
        str(obj.get("is_auth", "")).lower(),
        str(obj.get("is_capture", "")).lower(),
        str(obj.get("is_refunded", "")).lower(),
        str(obj.get("is_standalone_payment", "")).lower(),
        str(obj.get("is_voided", "")).lower(),
        str((obj.get("order") or {}).get("id", "")),
        str(obj.get("owner", "")),
        str(obj.get("pending", "")).lower(),
        str((obj.get("source_data") or {}).get("pan", "")),
        str((obj.get("source_data") or {}).get("sub_type", "")),
        str((obj.get("source_data") or {}).get("type", "")),
        str(obj.get("success", "")).lower(),
    ]
    expected_hmac = hmac.new(
        hmac_secret.encode("utf-8"),
        "".join(fields).encode("utf-8"),
        hashlib.sha512,
    ).hexdigest()
    if not hmac.compare_digest(expected_hmac, received_hmac):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid HMAC")

    if not obj.get("success"):
        return {"received": True, "processed": False}

    tx_id = str(obj.get("id") or "")
    if tx_id and tx_id in _PROCESSED_TX_IDS:
        return {"received": True, "processed": False, "duplicate": True}

    merchant_order_id = str((obj.get("order") or {}).get("merchant_order_id") or "")
    parts = merchant_order_id.split(":")
    if len(parts) < 2:
        return {"received": True, "processed": False}

    user_id, pack_id = parts[0], parts[1]
    pack = PACK_BY_ID.get(pack_id)
    if not pack:
        return {"received": True, "processed": False}

    paid_cents = int(obj.get("amount_cents") or 0)
    paid_currency = str(obj.get("currency") or "").upper()
    if paid_cents < int(pack["amount_cents"]) or paid_currency != "EGP":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Amount or currency mismatch.")

    if tx_id:
        _PROCESSED_TX_IDS.add(tx_id)

    coins_to_add = int(pack["coins"])
    try:
        firebase_user_store.adjust_coins(user_id, coins_to_add)
    except Exception:
        user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
        if user:
            user.coins_balance = int(getattr(user, "coins_balance", 0) or 0) + coins_to_add
            db.commit()

    return {"received": True, "processed": True, "user_id": user_id, "coins_added": coins_to_add}


@router.get("/admin/summary")
async def get_payments_admin_summary(
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> dict[str, Any]:
    if not getattr(current_user, "is_admin", False):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required.")
    return {
        "currency": "EGP",
        "provider": "paymob",
        "packs_count": len(COIN_PACKS),
        "packs": COIN_PACKS,
        "integrations": {
            "paymob_configured": bool(os.getenv("PAYMOB_API_KEY", "").strip() and os.getenv("PAYMOB_INTEGRATION_ID", "").strip()),
            "resend_configured": bool(os.getenv("RESEND_API_KEY", "").strip()),
            "firebase_enabled": bool(os.getenv("FIREBASE_USER_STORE_ENABLED", "").lower() in ("1", "true", "yes")),
        },
    }
