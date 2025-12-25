import motor.motor_asyncio
import urllib.parse
import sys

# ----------------------------------------------------------------
# ENTER YOUR RAW CREDENTIALS BELOW (NO < > BRACKETS)
# ----------------------------------------------------------------
# 1. Your MongoDB Username (e.g., harsh)
username = "harsh123" 

# 2. Your MongoDB Password (e.g., Password@123)
password = "Harsh@42774" 

# 3. Your Cluster Address (copy from Atlas URL)
# It is the part AFTER '@' and BEFORE '/'. 
# Example: cluster0.abcde.mongodb.net
cluster_address = "agribrain.izimyf1.mongodb.net"
# ----------------------------------------------------------------

print(f"🔌 Connecting to MongoDB...")

try:
    # STEP 1: Fix the password characters automatically
    safe_username = urllib.parse.quote_plus(username)
    safe_password = urllib.parse.quote_plus(password)

    # STEP 2: Build the URL manually (IGNORE the .env file)
    # This uses the fixed password
    MONGO_URL = f"mongodb+srv://{safe_username}:{safe_password}@{cluster_address}/?retryWrites=true&w=majority"

    # STEP 3: Connect
    client = motor.motor_asyncio.AsyncIOMotorClient(MONGO_URL)
    db = client.agri_brain_db

    # STEP 4: Define Collections (Must be outside try block if possible, but here is fine if it works)
    users_collection = db.get_collection("users")
    sessions_collection = db.get_collection("sessions")
    
    print(f"✅ Database Connected to: {cluster_address}")

except Exception as e:
    print(f"❌ FATAL DATABASE ERROR: {e}")
    # We exit because if DB fails, the server is useless
    sys.exit(1)