from pydantic import BaseModel, EmailStr, Field
from typing import Literal, Optional

class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8)
    role: str
    shop_name: Optional[str] = None
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None

class LoginIn(BaseModel):
    email: EmailStr
    password: str
    role: str

class ForgotPasswordIn(BaseModel):
    email: EmailStr

class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=32, max_length=128)
    password: str = Field(min_length=8)

class ShopUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    address: str = Field(min_length=3, max_length=300)
    phone: str = Field(default="", max_length=30)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    bw_price: float = Field(ge=0)
    color_price: float = Field(ge=0)
    duplex_discount: float = Field(ge=0, le=0.8)
    services: str = Field(min_length=1, max_length=300)
    is_open: bool = True

class OrderIn(BaseModel):
    document_id: int
    shop_id: int
    copies: int = Field(ge=1, le=500)
    duplex: bool = False
    color_mode: str = "mixed"
    paper_size: str = "A4"
    binding: str = "None"
    notes: str = ""

class AssistantMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)

class AssistantChatIn(BaseModel):
    messages: list[AssistantMessage] = Field(min_length=1, max_length=12)

class ProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)

class RazorpayOrderIn(BaseModel):
    method: Literal["upi", "netbanking"]

class RazorpayVerifyIn(BaseModel):
    razorpay_order_id: str = Field(min_length=1, max_length=80)
    razorpay_payment_id: str = Field(min_length=1, max_length=80)
    razorpay_signature: str = Field(min_length=1, max_length=256)
