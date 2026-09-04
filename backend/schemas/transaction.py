from pydantic import BaseModel, Field
from typing import Optional


class Transaction(BaseModel):
    transaction_id: str
    user_id: str
    amount: float = Field(gt=0)
    currency: str = "INR"
    payment_method: str
    location: str
    device_id: str
    ip_address: str
    transactions_last_10_min: int = Field(ge=0)
    is_new_device: bool = False
    is_international: bool = False
    merchant_category: str
    timestamp: Optional[str] = None
