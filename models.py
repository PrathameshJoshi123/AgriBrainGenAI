from pydantic import BaseModel, Field, validator
from typing import Optional, Dict, Any, List
from datetime import datetime
import uuid

# --- 1. USER AUTH & PROFILE (Prajwal's Form) ---
class SignupRequest(BaseModel):
    full_name: str = Field(..., min_length=1, description="Full name is required")
    phone_no: str = Field(..., min_length=10, max_length=10, description="10-digit phone number")
    village: str = Field(..., min_length=1, description="Village is required")
    city: str = Field(..., min_length=1, description="City is required")
    password: str = Field(..., min_length=6, description="Password must be at least 6 characters")
    confirm_password: str = Field(..., min_length=6, description="Confirm password is required")
    
    @validator('phone_no')
    def validate_phone(cls, v):
        if not v.isdigit():
            raise ValueError('Phone number must contain only digits')
        if len(v) != 10:
            raise ValueError('Phone number must be exactly 10 digits')
        return v

class LoginRequest(BaseModel):
    phone_no: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    mobile_number: str
    name: str
    session_id: str

class CropDetailsRequest(BaseModel):
    phone_no: str = Field(..., min_length=10, max_length=10, description="10-digit phone number")
    crop_type: str = Field(..., min_length=1, description="Crop type is required")
    goal: str = Field(..., min_length=1, description="Goal is required")
    preferred_language: str = Field(default="Marathi", description="Preferred language")
    
    @validator('phone_no')
    def validate_phone(cls, v):
        if not v.isdigit():
            raise ValueError('Phone number must contain only digits')
        if len(v) != 10:
            raise ValueError('Phone number must be exactly 10 digits')
        return v

class UserProfile(BaseModel):
    # This acts as the Unique ID (Primary Key)
    mobile_number: str  
    
    # Fields from the Marathi Form
    name: str           # "नाव"
    location: str       # "स्थान"
    
    # Auth fields
    password_hash: Optional[str] = None
    
    # Hidden fields (Defaults for logic)
    tank_size_liters: float = 20.0 

# --- 2. DIAGNOSIS REQUEST (From App) ---
class DiagnosisRequest(BaseModel):
    detected_disease: str  # e.g., "Tomato Early Blight"
    image_url: Optional[str] = None
    district: Optional[str] = "nasik"
    state: Optional[str] = "maharashtra"

# --- 3. SESSION LOG (For Database Storage) ---
class ConsultationSession(BaseModel):
    session_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    mobile_number: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    disease_detected: str
    
    # ADK Integration fields
    adk_user_id: Optional[str] = None  # MongoDB ObjectId as string
    adk_session_id: Optional[str] = None  # ADK session ID
    
    # Snapshot of user settings at that time
    context_snapshot: dict 
    
    # The Full Report (Prathamesh's JSON)
    adk_response: Dict[str, Any]
    
    # Chat History
    chat_history: List[dict] = []

# --- 4. CHAT (Follow-up Questions) ---
class ChatRequest(BaseModel):
    session_id: str
    mobile_number: str
    question: str