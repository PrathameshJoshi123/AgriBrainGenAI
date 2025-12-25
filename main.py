from fastapi import FastAPI, HTTPException, Body, Depends, Header
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from models import DiagnosisRequest, UserProfile, ConsultationSession, ChatRequest, SignupRequest, LoginRequest, CropDetailsRequest, TokenResponse
from database import users_collection, sessions_collection
import httpx
import uuid
import hashlib
import jwt
from datetime import datetime, timedelta
from typing import Optional
from bson import ObjectId

app = FastAPI(title="Agri-Brain Backend (Mobile Auth Version)")

# JWT Configuration
SECRET_KEY = "your-secret-key-change-this-in-production-12345"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 hours

# ADK Configuration
ADK_BASE_URL = "https://did-eddie-britain-jake.trycloudflare.com/apps/rootagent"
ADK_RUN_URL = "https://did-eddie-britain-jake.trycloudflare.com/run"

security = HTTPBearer()

# Helper function to create JWT token
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

# Helper function to verify JWT token
def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        mobile_number: str = payload.get("sub")
        session_id: str = payload.get("session_id")
        if mobile_number is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
        return {"mobile_number": mobile_number, "session_id": session_id}
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.JWTError:
        raise HTTPException(status_code=401, detail="Could not validate credentials")

@app.get("/")
def home():
    return {"status": "Agri-Brain System Online 🌾"}

# --- GET USER DETAILS (Protected) ---
@app.get("/auth/user/{mobile_number}")
async def get_user_details(mobile_number: str, token_data: dict = Depends(verify_token)):
    # Verify token matches request
    if token_data["mobile_number"] != mobile_number:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Fetch user data
    user_data = await users_collection.find_one({"mobile_number": mobile_number})
    
    if not user_data:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Return user details (exclude sensitive data)
    return {
        "mobile_number": user_data["mobile_number"],
        "name": user_data["name"],
        "village": user_data.get("village", ""),
        "city": user_data.get("city", ""),
        "location": user_data.get("location", ""),
        "crop_type": user_data.get("crop_type", ""),
        "goal": user_data.get("goal", ""),
        "language": user_data.get("language", "Marathi"),
        "tank_size_liters": user_data.get("tank_size_liters", 20.0),
        "created_at": user_data.get("created_at"),
        "last_login": user_data.get("last_login")
    }

# --- STEP 1: SIGNUP ---
@app.post("/auth/signup", response_model=TokenResponse)
async def signup(request: SignupRequest):
    try:
        print(f"Signup Request for: {request.phone_no}")
        
        # Validate password match
        if request.password != request.confirm_password:
            raise HTTPException(status_code=400, detail="Passwords do not match")
        
        # Check if user already exists
        existing_user = await users_collection.find_one({"mobile_number": request.phone_no})
        if existing_user:
            raise HTTPException(status_code=400, detail="User already exists with this phone number")
        
        # Hash password
        password_hash = hashlib.sha256(request.password.encode()).hexdigest()
        
        # Generate session ID
        session_id = str(uuid.uuid4())
        
        # Create user profile
        user_profile = {
            "mobile_number": request.phone_no,
            "name": request.full_name,
            "location": f"{request.village}, {request.city}",
            "village": request.village,
            "city": request.city,
            "crop_type": "",
            "goal": "",
            "language": "Marathi",
            "password_hash": password_hash,
            "tank_size_liters": 20.0,
            "created_at": datetime.utcnow(),
            "last_session_id": session_id
        }
        
        await users_collection.insert_one(user_profile)
        
        # Create JWT token
        access_token = create_access_token(
            data={"sub": request.phone_no, "session_id": session_id, "name": request.full_name}
        )
        
        return TokenResponse(
            access_token=access_token,
            token_type="bearer",
            mobile_number=request.phone_no,
            name=request.full_name,
            session_id=session_id
        )
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        print(f"Signup error: {e}")
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

# --- STEP 2: LOGIN ---
@app.post("/auth/login", response_model=TokenResponse)
async def login(request: LoginRequest = Body(...)):
    print(f"Login Request for: {request.phone_no}")
    
    # Find user
    user_data = await users_collection.find_one({"mobile_number": request.phone_no})
    
    if not user_data:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Verify password
    password_hash = hashlib.sha256(request.password.encode()).hexdigest()
    if user_data.get("password_hash") != password_hash:
        raise HTTPException(status_code=401, detail="Incorrect password")
    
    # Generate new session ID
    session_id = str(uuid.uuid4())
    
    # Update last session ID
    await users_collection.update_one(
        {"mobile_number": request.phone_no},
        {"$set": {"last_session_id": session_id, "last_login": datetime.utcnow()}}
    )
    
    # Create JWT token
    access_token = create_access_token(
        data={"sub": request.phone_no, "session_id": session_id, "name": user_data["name"]}
    )
    
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        mobile_number=user_data["mobile_number"],
        name=user_data["name"],
        session_id=session_id
    )

# --- STEP 3: UPDATE PROFILE (Protected) ---
@app.post("/auth/update-profile")
async def update_profile(user: UserProfile, token_data: dict = Depends(verify_token)):
    print(f"Profile Update for: {user.mobile_number}")
    
    # Verify token matches request
    if token_data["mobile_number"] != user.mobile_number:
        raise HTTPException(status_code=403, detail="Not authorized to update this profile")
    
    # Check if user exists
    existing_user = await users_collection.find_one({"mobile_number": user.mobile_number})
    if not existing_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Update profile (exclude password_hash if not provided)
    update_data = user.dict(exclude_unset=True, exclude={"password_hash"})
    
    await users_collection.update_one(
        {"mobile_number": user.mobile_number},
        {"$set": update_data}
    )
    
    return {
        "message": "Profile Updated Successfully",
        "mobile_number": user.mobile_number,
        "name": user.name
    }

# --- STEP 4: CROP DETAILS (Protected) ---
@app.post("/auth/crop-details")
async def update_crop_details(request: CropDetailsRequest, token_data: dict = Depends(verify_token)):
    try:
        print(f"Crop Details Update for: {request.phone_no}")
        
        # Verify token matches request
        if token_data["mobile_number"] != request.phone_no:
            raise HTTPException(status_code=403, detail="Not authorized to update this profile")
        
        # Check if user exists
        user_data = await users_collection.find_one({"mobile_number": request.phone_no})
        if not user_data:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Update crop details
        await users_collection.update_one(
            {"mobile_number": request.phone_no},
            {"$set": {
                "crop_type": request.crop_type,
                "goal": request.goal,
                "language": request.preferred_language
            }}
        )
        
        return {
            "message": "Crop Details Updated Successfully",
            "mobile_number": request.phone_no,
            "crop_type": request.crop_type,
            "goal": request.goal,
            "language": request.preferred_language
        }
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        print(f"Crop details error: {e}")
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

# Helper function to get or create ADK user ID
async def get_or_create_adk_user_id(mobile_number: str) -> str:
    """
    Get existing ADK user ID or create new one for the user
    This ensures same user always has same ADK user ID
    """
    user_data = await users_collection.find_one({"mobile_number": mobile_number})
    
    if user_data and user_data.get("adk_user_id"):
        return user_data["adk_user_id"]
    
    # Create new ADK user ID (format: u_xxxxx)
    adk_user_id = f"u_{str(ObjectId())[:10]}"
    
    # Save to user profile
    await users_collection.update_one(
        {"mobile_number": mobile_number},
        {"$set": {"adk_user_id": adk_user_id}}
    )
    
    return adk_user_id

# Helper function to create ADK session
async def create_adk_session(adk_user_id: str, adk_session_id: str, payload: dict) -> dict:
    """
    Create a session in ADK and send initial data
    """
    adk_url = f"{ADK_BASE_URL}/users/{adk_user_id}/sessions/{adk_session_id}"
    
    print(f"🔗 Creating ADK Session at: {adk_url}")
    print(f"📤 Sending payload: {payload}")
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(adk_url, json=payload)
            
            print(f"📥 ADK Response Status: {response.status_code}")
            
            if response.status_code == 200:
                response_data = response.json()
                print(f"✅ ADK Response Data: {response_data}")
                return response_data
            else:
                print(f"❌ ADK Error Response: {response.text}")
                return {"status": "error", "message": "ADK service unavailable"}
    
    except Exception as e:
        print(f"❌ ADK Request Failed: {str(e)}")
        return {"status": "error", "message": str(e)}

# Helper function to run ADK agent (generate report)
async def run_adk_agent(adk_user_id: str, adk_session_id: str, message: str = "Generate report") -> dict:
    """
    Send a message to ADK agent to generate report
    """
    run_payload = {
        "appName": "rootagent",
        "userId": adk_user_id,
        "sessionId": adk_session_id,
        "newMessage": {
            "role": "user",
            "parts": [{"text": message}]
        }
    }
    
    print(f"🚀 Running ADK Agent at: {ADK_RUN_URL}")
    print(f"📤 Run Payload: {run_payload}")
    
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(ADK_RUN_URL, json=run_payload)
            
            print(f"📥 ADK Run Response Status: {response.status_code}")
            
            if response.status_code == 200:
                response_data = response.json()
                print(f"✅ ADK Run Response Data: {response_data}")
                return response_data
            else:
                print(f"❌ ADK Run Error: {response.text}")
                return {"status": "error", "message": "ADK run failed"}
    
    except Exception as e:
        print(f"❌ ADK Run Request Failed: {str(e)}")
        return {"status": "error", "message": str(e)}

# Helper function to extract final JSON report from ADK response
def extract_final_json_report(adk_response: dict) -> dict:
    """
    Extract final_json_report from ADK response structure
    Dynamically finds SummaryAgent and extracts the report
    """
    import json
    
    try:
        # Check if response is a list or has a messages/items array
        if isinstance(adk_response, list):
            events = adk_response
        elif "messages" in adk_response:
            events = adk_response["messages"]
        elif "items" in adk_response:
            events = adk_response["items"]
        else:
            print("❌ Could not find messages/items array in ADK response")
            return None
        
        # 1. Find the specific dictionary where author is 'SummaryAgent'
        summary_event = next((item for item in events if item.get("author") == "SummaryAgent"), None)
        
        if summary_event:
            # 2. Extract the stringified JSON from the nested path
            report_string = summary_event["actions"]["stateDelta"].get("final_json_report")
            
            if report_string:
                print(f"✅ Found final_json_report from SummaryAgent")
                print(f"📄 Raw Report String (first 200 chars): {report_string[:200]}...")
                
                try:
                    # 3. Parse the JSON string to dict
                    final_report = json.loads(report_string)
                    print(f"✅ Successfully parsed final_json_report")
                    print(f"📊 Report contains keys: {list(final_report.keys())}")
                    return final_report
                except json.JSONDecodeError as e:
                    print(f"❌ Failed to parse JSON: {e}")
                    print(f"🔍 Problematic string: {report_string[:500]}")
                    return None
            else:
                print("⚠️ final_json_report field is empty")
                return None
        else:
            print("⚠️ SummaryAgent not found in events")
            print(f"📋 Available authors: {[item.get('author') for item in events if 'author' in item]}")
            return None
        
    except KeyError as e:
        print(f"❌ Key error while extracting report: {e}")
        print(f"🔍 Summary event structure: {summary_event if 'summary_event' in locals() else 'Not found'}")
        return None
    except Exception as e:
        print(f"❌ Unexpected error extracting final_json_report: {e}")
        import traceback
        print(traceback.format_exc())
        return None

# --- STEP 6-12: DIAGNOSIS & REPORT (Protected + ADK Integration) ---
@app.post("/consult/diagnose")
async def diagnose_process(request: DiagnosisRequest, token_data: dict = Depends(verify_token)):
    # Get mobile number from token
    mobile_number = token_data["mobile_number"]
    
    print(f"🔍 Diagnosis Request for {mobile_number}: {request.detected_disease}")
    print(f"=" * 80)

    # 1. Fetch User Context
    user_data = await users_collection.find_one({"mobile_number": mobile_number})
    
    if not user_data:
        user_data = {
            "language": "Marathi", 
            "tank_size_liters": 20, 
            "goal": "Unknown",
            "location": "Unknown"
        }
    
    # 2. Get or Create ADK User ID (persistent for this user)
    adk_user_id = await get_or_create_adk_user_id(mobile_number)
    print(f"👤 ADK User ID: {adk_user_id}")
    
    # 3. Create unique session IDs
    internal_session_id = str(uuid.uuid4())  # Our internal session ID
    adk_session_id = f"s_{str(uuid.uuid4())[:8]}"  # ADK session ID (s_xxxxx format)
    
    print(f"🆔 Internal Session ID: {internal_session_id}")
    print(f"🆔 ADK Session ID: {adk_session_id}")
    
    # 4. Prepare ADK payload
    # Extract district and state from user location or use request values
    location_parts = user_data.get("location", "").split(",")
    district = request.district or (location_parts[1].strip() if len(location_parts) > 1 else "nasik")
    state = request.state or "maharashtra"
    
    adk_payload = {
        "yolodetection": request.detected_disease.lower().replace(" ", "_"),
        "district": district.lower(),
        "state": state.lower(),
        "language": user_data.get("language", "English"),
        "last_message": ""
    }
    
    print(f"📦 ADK Payload: {adk_payload}")
    print(f"-" * 80)
    
    # 5. STEP 1: Create ADK Session
    print(f"STEP 1: Creating ADK Session...")
    adk_session_response = await create_adk_session(adk_user_id, adk_session_id, adk_payload)
    print(f"-" * 80)
    
    # 6. STEP 2: Run ADK Agent to Generate Report
    print(f"STEP 2: Running ADK Agent to Generate Report...")
    adk_run_response = await run_adk_agent(adk_user_id, adk_session_id, "Generate report")
    print(f"-" * 80)
    
    # 7. Extract final JSON report from ADK response
    print(f"STEP 3: Extracting final_json_report...")
    final_json_report = extract_final_json_report(adk_run_response)
    print(f"-" * 80)
    
    # 8. Prepare context snapshot
    context_snapshot = {
        "lang": user_data.get("language"),
        "tank_size": user_data.get("tank_size_liters", 20),
        "goal": user_data.get("goal"),
        "location": user_data.get("location"),
        "district": district,
        "state": state,
        "adk_user_id": adk_user_id,
        "adk_session_id": adk_session_id
    }
    
    # 9. Create final result - use ADK report if available, fallback to mock
    if final_json_report:
        print(f"✅ Using ADK final_json_report")
        report_data = final_json_report
    else:
        print(f"⚠️ Using fallback mock report")
        report_data = {
            "diagnosis": {
                "disease": "Early Blight",
                "chemical_solution": "Mancozeb",
                "organic_solution": "Neem oil spray"
            },
            "compliance": {
                "eu_export_status": "Banned in EU",
                "recommendation": "Use Neem oil spray (20-30ml/20L + 5ml soap) for EU exports",
                "safety_gear": ["Nitrile gloves", "N95 mask"],
                "tank_dose": "50-60g Mancozeb/20L"
            },
            "economics": {
                "mandi_price": "₹20/kg",
                "potential_savings": "₹100,000",
                "decision": "PROCEED"
            },
            "tutorial": {
                "video_title": "How to control disease of tomato crop #farming",
                "video_url": "https://www.youtube.com/watch?v=OYaHs1ypeBU",
                "application_tip": "Apply Mancozeb or Neem oil spray early in the morning or late afternoon to avoid leaf burn and ensure better absorption."
            },
            "weather": {
                "spray_advice": {
                    "spray_time": "Yes",
                    "conditions": {
                        "precipitation": "0.0 mm (No rain for next 3 days)",
                        "daytime_temperature_range": "26.5°C to 27.3°C (ideal for spraying)",
                        "humidity_range": "60-63% (moderate, acceptable for spraying)"
                    },
                    "recommendations": [
                        {
                            "best_time": "Early morning or late afternoon",
                            "reason": "Avoid high temperatures and ensure better absorption"
                        },
                        {
                            "solution_choice": "Chemical (Mancozeb) or Organic (Neem oil)",
                            "note": "Both can be applied effectively under current conditions"
                        },
                        {
                            "humidity_warning": "Monitor humidity; avoid spraying if humidity rises significantly to prevent fungal growth"
                        }
                    ]
                }
            }
        }
    
    # 10. Create response for frontend (clean structure)
    frontend_response = {
        "invocationId": internal_session_id,
        "status": "finalized",
        "report_data": report_data
    }
    
    # 11. Save complete data to MongoDB (including internal details)
    full_adk_result = {
        "invocationId": internal_session_id,
        "status": "finalized",
        "adk_session_id": adk_session_id,
        "adk_user_id": adk_user_id,
        "report_data": report_data,
        "adk_session_response": adk_session_response,
        "adk_run_response": adk_run_response
    }
    
    session_log = ConsultationSession(
        session_id=internal_session_id,
        mobile_number=mobile_number,
        disease_detected=request.detected_disease,
        adk_user_id=adk_user_id,
        adk_session_id=adk_session_id,
        context_snapshot=context_snapshot,
        adk_response=full_adk_result
    )
    await sessions_collection.insert_one(session_log.dict())
    
    print(f"💾 Session saved to database")
    print(f"=" * 80)
    print(f"✅ Diagnosis process completed successfully!")
    print(f"📤 Sending clean response to frontend")
    print(f"=" * 80)
    
    # Return only essential data to frontend
    return frontend_response

# --- STEP 13: HISTORY (My Consultations) (Protected) ---
@app.get("/users/{mobile_number}/history")
async def get_user_history(mobile_number: str, token_data: dict = Depends(verify_token)):
    # Verify token matches request
    if token_data["mobile_number"] != mobile_number:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    cursor = sessions_collection.find({"mobile_number": mobile_number}).sort("timestamp", -1)
    history = await cursor.to_list(length=50)
    
    # Fix ObjectId for JSON and include ADK info
    for doc in history:
        doc["_id"] = str(doc["_id"])
        
    return history

# --- STEP 14-17: CHATBOT (Protected + ADK Integration) ---
@app.post("/consult/chat")
async def chat_with_agri_brain(request: ChatRequest, token_data: dict = Depends(verify_token)):
    # Verify token matches request
    if token_data["mobile_number"] != request.mobile_number:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Fetch the specific session
    session_data = await sessions_collection.find_one({"session_id": request.session_id})
    
    if not session_data:
        raise HTTPException(status_code=404, detail="Session not found")

    # Get ADK session info
    adk_user_id = session_data.get("adk_user_id")
    adk_session_id = session_data.get("adk_session_id")
    
    if adk_user_id and adk_session_id:
        print(f"💬 Chat Request for session: {adk_session_id}")
        print(f"=" * 80)
        
        # Use the /run endpoint for chat follow-ups
        adk_chat_response = await run_adk_agent(adk_user_id, adk_session_id, request.question)
        
        # Extract answer from ADK response
        if adk_chat_response.get("status") != "error":
            # Try to find the latest assistant message
            answer_text = ""
            
            if isinstance(adk_chat_response, list):
                messages = adk_chat_response
            elif "messages" in adk_chat_response:
                messages = adk_chat_response["messages"]
            elif "items" in adk_chat_response:
                messages = adk_chat_response["items"]
            else:
                messages = []
            
            # Look for the last message from assistant/agent
            for message in reversed(messages):
                author = message.get("author", "")
                if "Agent" in author or author == "assistant":
                    content = message.get("content", "")
                    if isinstance(content, list) and len(content) > 0:
                        answer_text = content[0].get("text", "")
                    elif isinstance(content, str):
                        answer_text = content
                    
                    if answer_text:
                        break
            
            mock_answer = answer_text if answer_text else f"तुमच्या {session_data.get('disease_detected')} या रोगासाठी, होय, तुम्ही हे औषध वापरू शकता."
        else:
            mock_answer = f"तुमच्या {session_data.get('disease_detected')} या रोगासाठी, होय, तुम्ही हे औषध वापरू शकता."
    else:
        # Fallback if no ADK session exists
        mock_answer = f"तुमच्या {session_data.get('disease_detected')} या रोगासाठी, होय, तुम्ही हे औषध वापरू शकता."

    # Update Chat History in DB
    await sessions_collection.update_one(
        {"session_id": request.session_id},
        {"$push": {"chat_history": {"q": request.question, "a": mock_answer, "timestamp": datetime.utcnow()}}}
    )

    return {"answer": mock_answer}