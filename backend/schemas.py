"""Pydantic models = the shape of data the API accepts. FastAPI validates automatically."""
import ipaddress
import uuid
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=100)


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_.-]+$")
    full_name: str = Field(min_length=2, max_length=80)
    password: str = Field(min_length=8, max_length=100)


class TransactionIn(BaseModel):
    transaction_id: Optional[str] = None
    user_id: str = "USR-1001"
    amount: float = Field(gt=0, le=10_000_000)
    currency: str = "INR"
    payment_method: str = "UPI"
    location: str = "Bengaluru"
    merchant: str = Field(default="Unknown merchant", max_length=80)
    merchant_category: str = "Shopping"
    device_id: str = ""
    ip_address: str = ""
    transactions_last_10_min: int = Field(default=1, ge=0, le=500)
    is_new_device: bool = False
    is_international: bool = False
    timestamp: Optional[str] = None  # ISO format, e.g. 2026-12-20T16:45:00

    @field_validator("payment_method")
    @classmethod
    def _upper(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("ip_address")
    @classmethod
    def _ip(cls, v: str) -> str:
        v = v.strip()
        if v:
            ipaddress.ip_address(v)  # raises ValueError -> HTTP 422 if invalid
        return v

    def with_id(self) -> "TransactionIn":
        if not self.transaction_id:
            self.transaction_id = "TXN-" + uuid.uuid4().hex[:10].upper()
        return self


class SettingsIn(BaseModel):
    review_threshold: int = Field(ge=5, le=95)
    block_threshold: int = Field(ge=10, le=100)
    alert_on_review: bool = True


class MessageScanIn(BaseModel):
    text: str = Field(min_length=3, max_length=2000)


class AlertStatusIn(BaseModel):
    status: str = Field(pattern="^(resolved|false_positive|open)$")
