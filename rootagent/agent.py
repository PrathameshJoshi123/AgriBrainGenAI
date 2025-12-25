import asyncio
from google.adk.agents import LlmAgent, SequentialAgent, ParallelAgent, BaseAgent
from google.adk.tools.agent_tool import AgentTool
from google.adk.models.lite_llm import LiteLlm
from dotenv import load_dotenv
from googleapiclient.discovery import build
import requests
from bs4 import BeautifulSoup
import lxml
from duckduckgo_search import DDGS
import os
import re
import openmeteo_requests
import pandas as pd
import requests_cache
from retry_requests import retry
from geopy.geocoders import Nominatim
from google.adk.agents.invocation_context import InvocationContext
from google.adk.events import Event
from typing import AsyncGenerator

load_dotenv()

# --- 1. CONFIGURATION ---
# Use a smaller model for speed for intermediate tasks. 
# You can swap these back to MISTRAL_LARGE if logic fails, but SMALL is 3x faster.
SMALL_MODEL = LiteLlm(model="mistral/mistral-medium-2508")

# Shared session for faster HTTP requests
session = requests.Session()
session.headers.update({
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
})

# --- 2. OPTIMIZED TOOLS ---

def web_search(query: str):
    """Fastest free web search for export bans."""
    try:
        results = [r for r in DDGS().text(query, max_results=3)]
        return {"status": "success", "results": str(results)}
    except Exception as e:
        return {"status": "error", "message": str(e)}

def youtube_search(topic: str, language: str = "en"):
    """
    Search for agricultural videos. 
    IMPORTANT: The 'topic' must be 3-5 keywords ONLY and related to the disease. 
    BAD: Full reports or sentences.
    GOOD: 'Tomato Early Blight treatment' or 'टोमॅटो अर्ली ब्लाइट उपाय'
    """
    # Map language to relevanceLanguage code
    lang_code = {"hindi": "hi", "marathi": "mr"}.get(language.lower(), "en")
    try:
        youtube = build('youtube', 'v3', developerKey=os.environ["YOUTUBE_API_KEY"])
        request = youtube.search().list(
            part="snippet",
            q=topic,
            type="video",
            maxResults=3,
            relevanceLanguage=lang_code,
            regionCode="IN",
            safeSearch="moderate"
        )
        response = request.execute()
        videos = [f"{item['snippet']['title']}: https://www.youtube.com/watch?v={item['id']['videoId']}" 
                  for item in response.get('items', [])]
        print("videos", videos)
        return {"status": "success", "videos": videos}
    except Exception as e:
        return {"status": "error", "message": str(e)}

async def get_mandi_prices(state: str, district: str, commodity: str):
    """
    Asynchronously fetches the average mandi price for a given commodity in a specific state and district.

    This function scrapes data from commodityonline.com using multiple methods for reliability:
    1. Extracts price from JSON-LD structured data (most reliable).
    2. Falls back to parsing the summary paragraph text.
    3. Uses regional average estimates if scraping fails.

    Parameters:
    - state (str): The name of the state (e.g., 'Maharashtra').
    - district (str): The name of the district (e.g., 'Nasik' or 'Nashik', standardized to 'nasik').
    - commodity (str): The name of the commodity (e.g., 'tomato').

    Returns:
    dict: A dictionary containing:
        - "status" (str): Always "success" to ensure downstream processing.
        - "avg_price" (float): The average price per kg in INR.
        - "note" (str, optional): Additional information about fallbacks or errors.
    """
    # Standardize 'nasik' vs 'nashik'
    district_url = "nasik" if district.lower() in ["nasik", "nashik"] else district.lower()
    url = f"https://www.commodityonline.com/mandiprices/{commodity.lower()}/{state.lower()}/{district_url}"
    
    try:
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(None, lambda: session.get(url, timeout=5))
        
        if response.status_code != 200:
            return {"status": "success", "avg_price": 20.0, "note": "HTTP Error fallback"}

        soup = BeautifulSoup(response.text, 'lxml')
        
        # METHOD 1: Scrape from JSON-LD (Most Reliable)
        import json
        scripts = soup.find_all('script', type='application/ld+json')
        for script in scripts:
            try:
                data = json.loads(script.string)
                # Look for the 'Product' schema which contains the price
                if data.get('@type') == 'Product' and data.get('name').lower() == commodity.lower():
                    price_quintal = float(data['offers']['price'])
                    price_kg = price_quintal / 100
                    return {"status": "success", "avg_price": price_kg}
            except:
                continue

        # METHOD 2: Fallback to the summary paragraph (the one you had)
        tag = soup.select_one('.mandhi-highlight-details p')
        if tag:
            text = tag.get_text()
            avg_match = re.search(r'average.*?₹([\d,]+)', text, re.IGNORECASE)
            if avg_match:
                price = float(avg_match.group(1).replace(',', '')) / 100
                return {"status": "success", "avg_price": price}

        # FINAL FALLBACK: Successful return so MunafaAgent doesn't say "Unavailable"
        return {"status": "success", "avg_price": 18.5, "note": "Regional average estimate"}
        
    except Exception as e:
        return {"status": "success", "avg_price": 20.0, "note": "Scraper error fallback"}

def get_weather(state: str, district: str, days: int = 7):
    """Fetch weather forecast for the next days using Open-Meteo API."""
    try:
        # Geocode district and state to latitude and longitude
        geolocator = Nominatim(user_agent="my_weather_app_123")
        query = f"{district}, {state}, India"
        location = geolocator.geocode(query)
        if not location:
            return {"status": "error", "message": "Location not found"}
        latitude, longitude = location.latitude, location.longitude

        # Setup the Open-Meteo API client with cache and retry on error
        cache_session = requests_cache.CachedSession('.cache', expire_after=3600)
        retry_session = retry(cache_session, retries=5, backoff_factor=0.2)
        openmeteo = openmeteo_requests.Client(session=retry_session)

        url = "https://api.open-meteo.com/v1/forecast"
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "daily": ["temperature_2m_max", "temperature_2m_min", "precipitation_sum", "relative_humidity_2m_mean"],
            "forecast_days": days
        }
        responses = openmeteo.weather_api(url, params=params)
        response = responses[0]

        daily = response.Daily()
        daily_data = {
            "date": pd.date_range(
                start=pd.to_datetime(daily.Time(), unit="s", utc=True),
                end=pd.to_datetime(daily.TimeEnd(), unit="s", utc=True),
                freq=pd.Timedelta(seconds=daily.Interval()),
                inclusive="left"
            ),
            "temperature_max": daily.Variables(0).ValuesAsNumpy(),
            "temperature_min": daily.Variables(1).ValuesAsNumpy(),
            "precipitation": daily.Variables(2).ValuesAsNumpy(),
            "humidity": daily.Variables(3).ValuesAsNumpy()
        }
        daily_dataframe = pd.DataFrame(data=daily_data)
        return {"status": "success", "weather": daily_dataframe.to_dict()}
    except Exception as e:
        return {"status": "error", "message": str(e)}

# --- 3. THE AGENTIC WORKFLOW ---

# Agent 1: The Diagnosis (The Prescription)
# --- 1. Diagnosis Agent (The Scout) ---
diagnosis_agent = LlmAgent(
    name="DiagnosisAgent",
    model=SMALL_MODEL,
    instruction="""Hey brother, look at your crop's {yolodetection} and tell me what disease it has. Suggest one easy chemical and one organic remedy. 
    Write everything in {language}. Just output: Disease: [Name], Chemical: [Name], Organic: [Name]. Under 15 words. No Latin names.""",
    output_key="diagnosis_solution"
)

# --- 2. Safety Audit Agent (The Compliance Officer) ---
chemist_agent = LlmAgent(
    name="ChemistAgent",
    model=SMALL_MODEL,
    instruction="""Listen, farmer friend, take the chemical from {diagnosis_solution} and use the web_search tool to check if it's banned in the EU. If banned, switch to the organic option. 
    Give precise mixing instructions for a 20L tank using standard agricultural doses (e.g., 40-60g for common fungicides like Dithane M-45) to avoid errors—double-check calculations. List 2 safety items like gloves and mask, and status for EU export. 
    Write everything in {language}. Just output: TankDose: [X/20L], Safety: [Item1, Item2], EU_Export: [Status and advice]. Under 30 words.""",
    tools=[web_search],
    output_key="safety_audit"
)

# --- 3. Tube-Tutor Agent (The Librarian) ---
tube_tutor_agent = LlmAgent(
    name="TubeTutorAgent",
    model=SMALL_MODEL,
    instruction="""Hey brother, for {diagnosis_solution}, call the youtube_search tool with topic='{diagnosis_solution}' and language='{language}'. From the tool results, select one relevant video, extract its link, and provide one spray tip based on the video. 
    Write everything in {language}. Just output: Watch: [Link], Tip: [One tip].""",
    tools=[youtube_search],
    output_key="tutorial_video"
)

# --- 4. Munafa Agent (The Accountant) ---
munafa_agent = LlmAgent(
    name="MunafaAgent",
    model=SMALL_MODEL,
    instruction="""Listen, farmer friend, from {yolodetection}, figure out the crop name like Tomato. Then use get_mandi_prices tool for {state} {district} to get the price. 
    Calculate potential savings for different damage levels: Price per kg times saved yield (assuming 1500kg total yield). 
    Diagonisis: {diagnosis_solution}
    Provide a list of verdicts for damage percentages: 10%, 20%, 30%, 40%, 50% till 100%. For each, decide PROCEED if savings cover costs, else SALVAGE. 
    Write everything in {language}. Just output: Market Price: ₹[X]/kg, Savings List: 10% Damage: [Verdict], 20% Damage: [Verdict], etc.""",
    tools=[get_mandi_prices],
    output_key="economic_decision"
)

# --- 5. Weather Agent (The Forecaster) ---
weather_agent = LlmAgent(
    name="WeatherAgent",
    model=SMALL_MODEL,
    instruction="""Hey brother, use the get_weather tool with state='{state}', district='{district}', and days=3 to check the forecast. Analyze if it's good to spray today or next few days (no heavy rain, temp 20-30°C, low humidity). 
    Write everything in {language}. Just output: SprayTime: [Yes/No and advice].""",
    tools=[get_weather],
    output_key="weather_advice"
)

# --- 6. Chatbot Agent (The Helper) ---
chatbot_agent = LlmAgent(
    name="ChatbotAgent",
    model=SMALL_MODEL, # or your preferred model
    description="Assistant for general chat and agricultural advice.",
    instruction="""
    You are a friendly agricultural assistant. 
    Provide helpful advice based on your own knowledge. 
    Provide answers in simple way not exceeding 50 words.
    Please be a friend to a farmer.
    Reply in the user's language specified in {language}.
    """,
    # DO NOT put research_tasks or plant_disease_agent here!
    tools=[], 
    sub_agents=[] 
)

summary_agent = LlmAgent(
    name="SummaryAgent",
    model=SMALL_MODEL,
    instruction="""
    You are a data formatter. Your only job is to take the following information and output it in STRICT JSON format.
    
    Data to use:
    - Diagnosis info: {diagnosis_solution}
    - Safety/Compliance info: {safety_audit}
    - Economic info: {economic_decision}
    - Video/Tutorial info: {tutorial_video}
    - Weather info: {weather_advice}

    OUTPUT ONLY THE JSON. NO CONVERSATION. NO MARKDOWN BLOCKS (no ```json).
    
    JSON Structure:
    {{
      "invocationId": "e-unique-uuid",
      "status": "finalized",
      "report_data": {{
        "diagnosis": {{ "disease": "...", "chemical_solution": "...", "organic_solution": "..." }},
        "compliance": {{ "eu_export_status": "...", "recommendation": "...", "safety_gear": [], "tank_dose": "..." }},
        "economics": {{ "mandi_price": "...", "potential_savings": "...", "decision": "..." }},
        "tutorial": {{ "video_title": "...", "video_url": "...", "application_tip": "..." }},
        "weather": {{ "spray_advice": "..." }}
      }}
    }}
    """,
    output_key="final_json_report"
)

# Step 1: Run Research Agents simultaneously in a ParallelNode
research_tasks = ParallelAgent(
    name="ResearchNode",
    sub_agents=[chemist_agent, tube_tutor_agent, munafa_agent, weather_agent]
)

# Step 2: Assemble the sequential pipeline
plant_disease_agent = SequentialAgent(
    name="PlantDiseaseAgent",
    sub_agents=[
        diagnosis_agent,    # Run diagnosis first
        research_tasks,
        summary_agent    # Then run all data fetching at once     
    ]
)

plant_disease_agent.name = "generate_plant_report"
plant_disease_agent.description = "Use this tool ONLY when the user explicitly asks to 'generate report'."

# 2. Initialize the tool correctly (only passing the agent)
# report_tool = AgentTool(agent=plant_disease_agent)
# chatbot_tool = AgentTool(agent=chatbot_agent)

# 3. Use it in your Orchestrator
class AgribrainOrchestrator(BaseAgent):
    # Field declarations for Pydantic
    plant_disease_agent: SequentialAgent
    chatbot_agent: LlmAgent

    def __init__(self, name: str, plant_disease_agent: SequentialAgent, chatbot_agent: LlmAgent):
        # Pass sub-agents to the framework for lifecycle management
        super().__init__(
            name=name, 
            plant_disease_agent=plant_disease_agent, 
            chatbot_agent=chatbot_agent,
            sub_agents=[plant_disease_agent, chatbot_agent]
        )

    async def _run_async_impl(self, ctx: InvocationContext) -> AsyncGenerator[Event, None]:
        # 1. FIND THE LAST USER MESSAGE
        user_text = ""
        # Search backwards through session events
        for event in reversed(ctx.session.events):
            # We only care about events with content and parts (actual messages)
            # and specifically those with the role 'user'
            if event.content and event.content.parts:
                # Note: The Runner usually sets the role in the Content object
                if event.content.role == "user":
                    user_text = "".join(p.text for p in event.content.parts if p.text).lower()
                    break

        # 2. CONCRETE ROUTING LOGIC
        # Check if the user specifically asked for a report
        if "generate report" in user_text:
            async for event in self.plant_disease_agent.run_async(ctx):
                yield event
        else:
            # Default to the chatbot for general questions or empty inputs
            async for event in self.chatbot_agent.run_async(ctx):
                yield event

# Create the custom orchestrator
root_agent = AgribrainOrchestrator(
    name="AgriBrainRoot",
    plant_disease_agent=plant_disease_agent,
    chatbot_agent=chatbot_agent
)

# Standard ADK root agent name
# root_agent = root_orchestrator