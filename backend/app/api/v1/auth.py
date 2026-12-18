import re
from datetime import datetime, timezone
from pydantic import BaseModel, Field, field_validator
from fastapi import APIRouter, HTTPException, status
from app.db.database import find_user_by_email, save_user, is_db_connected
from app.utils.security import hash_password, verify_pass

router = APIRouter()

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
NAME_REGEX = re.compile(r"^[A-Za-z][A-Za-z\s'.-]{1,59}$")


def _validate_email(value: str) -> str:
    cleaned = (value or "").strip().lower()
    if not EMAIL_REGEX.match(cleaned):
        raise ValueError("Please enter a valid email address.")
    return cleaned


def _validate_strong_password(value: str) -> str:
    if not value:
        raise ValueError("Password is required.")
    if any(ch.isspace() for ch in value):
        raise ValueError("Password cannot contain spaces.")
    if len(value) < 8 or len(value) > 64:
        raise ValueError("Password must be between 8 and 64 characters.")
    if not re.search(r"[A-Z]", value):
        raise ValueError("Password must contain at least one uppercase letter.")
    if not re.search(r"[a-z]", value):
        raise ValueError("Password must contain at least one lowercase letter.")
    
    return value


class SignupRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=60)
    email: str
    password: str

    @field_validator("name")
    @classmethod
    def check_name(cls, v: str) -> str:
        cleaned = re.sub(r"\s+", " ", (v or "").strip())
        if len(cleaned) < 2 or not NAME_REGEX.match(cleaned):
            raise ValueError("Full name must be at least 2 letters and contain only valid name characters.")
        return cleaned

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email(v)

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_strong_password(v)


class LoginRequest(BaseModel):
    email: str
    password: str

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return _validate_email(v)

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Password cannot be empty or spaces.")
        if any(ch.isspace() for ch in v):
            raise ValueError("Password cannot contain spaces.")
        return v


@router.post("/signup")
async def signup(payload: SignupRequest):
    email = payload.email
    name = payload.name

    try:
        existing = await find_user_by_email(email)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email is already registered. Please sign in instead.",
            )

        user_doc = {
            "name": name,
            "email": email,
            "password_hash": hash_password(payload.password),
            "created_at": datetime.now(timezone.utc),
        }

        user_id = await save_user(user_doc)

        user_info = {
            "id": user_id,
            "name": name,
            "email": email,
        }

        return {
            "status": "success",
            "message": "Account created successfully",
            "user": user_info,
            "users": user_info,
            "db_connected": is_db_connected(),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Registration failed: {str(e)}",
        )


@router.post("/login")
async def login(payload: LoginRequest):
    email = payload.email

    try:
        user = await find_user_by_email(email)
        if not user or not verify_pass(payload.password, user.get("password_hash", "")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password. Please check your credentials.",
            )

        user_info = {
            "id": str(user.get("_id", user.get("id", ""))),
            "name": user.get("name", "User"),
            "email": user.get("email", email),
        }

        return {
            "status": "success",
            "message": "Signed in successfully",
            "user": user_info,
            "users": user_info,
            "db_connected": is_db_connected(),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Login failed: {str(e)}",
        )
