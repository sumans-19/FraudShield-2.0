"""
telegram_bot.py

Standalone long-polling Telegram bot process.
Communicates with the shared scam classifier and session store, providing
instant safety verdicts, guided incident reports, and city-risk subscription alerts.

Run with: python -m multichannel.telegram_bot
"""

import sys
import os
import asyncio
import logging
import random
import time

# Make sure backend folder is in path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup
from telegram.request import HTTPXRequest
from telegram.ext import (
    ApplicationBuilder,
    CommandHandler,
    MessageHandler,
    CallbackQueryHandler,
    ContextTypes,
    filters,
)

from multichannel import session_store
from multichannel import entity_extractor
from multichannel import report_generator
from multichannel import language
import scam_classifier
from geo_data_generator import INDIAN_CITIES

# Setup logs
logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s", level=logging.INFO
)
log = logging.getLogger("telegram_bot")

# In-memory mapping of telegram chat_id -> session_id
_chat_sessions = {}
# In-memory mapping of telegram chat_id -> generated report dict
_chat_reports = {}
# In-memory subscription list: chat_id -> city_name (str)
_subscriptions = {}

HELP_TEXT = """🛡️ *FraudShield AI Bot*

I am your personal safety assistant to detect Indian cyber-fraud. 

*Send me details* of any suspicious call, video request, message, or UPI transaction you received (at least 10+ characters) to analyze it.

*Supported Commands:*
/start - Greet and explain privacy policy
/subscribe <city> - Subscribe to critical fraud alerts for a city (e.g. /subscribe Bangalore)
/unsubscribe - Unsubscribe from alerts
/status - Check backend status
"""

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Greets the user and explains privacy-by-design policy."""
    chat_id = str(update.effective_chat.id)
    
    # Initialize a new session
    session_id = session_store.create_session("telegram", meta={"chat_id": chat_id})
    _chat_sessions[chat_id] = session_id
    
    welcome = (
        "👋 *Welcome to FraudShield AI Bot!* \n\n"
        "Your safety is our priority. You can send me any text description of a call, message, "
        "or Skype/WhatsApp incident you experienced, and I will analyze it for scam patterns.\n\n"
        "🔒 *Privacy-by-Design Promise:*\n"
        "Your raw messages are analyzed strictly in memory and are *never* stored in any database. "
        "Sessions expire automatically after 30 minutes of inactivity.\n\n"
        "To get started, simply type a description of the call you received (at least 10 characters)."
    )
    
    await update.message.reply_text(
        welcome,
        parse_mode="Markdown",
        reply_markup=InlineKeyboardMarkup([
            [InlineKeyboardButton("📖 Show Commands / Help", callback_data="show_help")]
        ])
    )

async def help_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Sends command guide."""
    await update.message.reply_text(HELP_TEXT, parse_mode="Markdown")

async def status_cmd(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Displays status of the AI verification engine."""
    import main
    status = "running"
    incidents = len(main.live_incidents) if hasattr(main, "live_incidents") else 0
    await update.message.reply_text(
        f"🟢 *FraudShield AI Engine Status:* Online\n"
        f"📍 *Active Live Ingested Incidents:* {incidents}\n"
        f"⚡ *Session Expiration TTL:* {session_store.TTL_MINUTES} mins",
        parse_mode="Markdown"
    )

async def subscribe(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Subscribe user to critical fraud alerts for a specific Indian city."""
    chat_id = str(update.effective_chat.id)
    if not context.args:
        await update.message.reply_text("❌ Please specify a city name. E.g. `/subscribe Delhi` or `/subscribe Bangalore`", parse_mode="Markdown")
        return
        
    query_city = " ".join(context.args).strip().lower()
    
    # Match city
    matched_city = None
    for c_name, _, _ in INDIAN_CITIES:
        if c_name.lower() == query_city:
            matched_city = c_name
            break
            
    if not matched_city:
        # Try soft match
        for c_name, _, _ in INDIAN_CITIES:
            if query_city in c_name.lower():
                matched_city = c_name
                break
                
    if not matched_city:
        valid_cities = ", ".join([c[0] for c in INDIAN_CITIES[:8]])
        await update.message.reply_text(f"❌ Unknown city. Please choose from monitored metros like: {valid_cities} etc.")
        return
        
    _subscriptions[chat_id] = matched_city
    await update.message.reply_text(f"✅ *Subscribed!* I will notify you immediately if the fraud risk level in *{matched_city}* changes to CRITICAL.", parse_mode="Markdown")

async def unsubscribe(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Remove user subscription."""
    chat_id = str(update.effective_chat.id)
    if chat_id in _subscriptions:
        city = _subscriptions.pop(chat_id)
        await update.message.reply_text(f"✅ Unsubscribed from fraud alerts for {city}.")
    else:
        await update.message.reply_text("ℹ️ You do not have any active subscriptions.")

async def process_message(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Classify user text, extract details, and suggest actions with buttons."""
    chat_id = str(update.effective_chat.id)
    text = update.message.text.strip()
    
    if len(text) < 10:
        await update.message.reply_text("⚠️ Please describe the message or call in at least 10 characters so I can analyze it properly.")
        return
        
    # Get or create session
    session_id = _chat_sessions.get(chat_id)
    if not session_id or not session_store.get_session(session_id):
        session_id = session_store.create_session("telegram", meta={"chat_id": chat_id})
        _chat_sessions[chat_id] = session_id
        
    session = session_store.get_session(session_id)
    
    # Send typing status
    await context.bot.send_chat_action(chat_id=chat_id, action="typing")
    
    # Process
    try:
        ai_analysis = scam_classifier.analyze_scam_risk(text)
        keyword_matches = scam_classifier.quick_keyword_check(text)
        ts = scam_classifier.now_iso()
        
        # Translation support
        lang_code, translated_explanation = language.detect_and_respond(text, ai_analysis.get("explanation", ""))
        _, translated_action = language.detect_and_respond(text, ai_analysis.get("recommended_action", ""))
        if lang_code in ["hi", "kn"]:
            ai_analysis["explanation"] = translated_explanation
            ai_analysis["recommended_action"] = translated_action
            session["lang"] = lang_code
            
        session["history"].append({"role": "user", "text": text, "ts": ts})
        session["history"].append({"role": "assistant", "text": ai_analysis.get("explanation", ""), "ts": ts})
        
        risk_level = ai_analysis.get("risk_level", "SAFE")
        risk_score = ai_analysis.get("risk_score", 0)
        explanation = ai_analysis.get("explanation", "")
        recommended_action = ai_analysis.get("recommended_action", "")
        
        # Map visual indicators
        if risk_level == "HIGH_RISK_SCAM":
            verdict_emoji = "🔴 *HIGH RISK SCAM DETECTED*"
            score_bar = "🟥🟥🟥🟥🟥🟥🟥🟥🟥🟥"
        elif risk_level == "SUSPICIOUS":
            verdict_emoji = "🟡 *SUSPICIOUS / MEDIUM RISK*"
            score_bar = "🟨🟨🟨🟨🟨⬜⬜⬜⬜⬜"
        else:
            verdict_emoji = "🟢 *SAFE / LOW RISK*"
            score_bar = "🟩🟩⬜⬜⬜⬜⬜⬜⬜⬜"
            
        response_msg = (
            f"{verdict_emoji}\n"
            f"📈 *Risk Score:* {risk_score}/100\n"
            f"{score_bar}\n\n"
            f"ℹ️ *AI Analysis:* {explanation}\n\n"
            f"🚨 *Recommendation:* {recommended_action}"
        )
        
        # Keyboard buttons
        keyboard = []
        
        if risk_level == "HIGH_RISK_SCAM":
            session_store.increment_high_risk()
            # Generate guided report
            entities = entity_extractor.extract_all_entities(text)
            report = report_generator.build_report(text, ai_analysis, entities, "telegram")
            _chat_reports[chat_id] = report
            
            keyboard.append([InlineKeyboardButton("📋 Get Guided Report", callback_data="get_report")])
            keyboard.append([InlineKeyboardButton("🚨 Report to 1930 Helpline", callback_data="call_1930")])
            
            # Sync live incident feed
            try:
                import httpx
                post_data = {
                    "channel": "telegram",
                    "text": text,
                    "session_id": session_id,
                    "risk_level": risk_level,
                    "ts": ts
                }
                with httpx.Client() as client:
                    client.post("http://127.0.0.1:8002/api/channel/log-incident", json=post_data, timeout=5.0)
            except Exception as e:
                log.warning("Could not sync live incident via API: %s", e)
                
        keyboard.append([InlineKeyboardButton("🔁 Analyze Another", callback_data="reset_session")])
        
        await update.message.reply_text(
            response_msg,
            parse_mode="Markdown",
            reply_markup=InlineKeyboardMarkup(keyboard)
        )
    except Exception as exc:
        log.error("Scam verification error: %s", exc)
        await update.message.reply_text("❌ Something went wrong while analyzing the scam details. Please try again.")

async def button_callback(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Handles inline keyboard responses."""
    query = update.callback_query
    await query.answer()
    
    chat_id = str(query.message.chat.id)
    
    if query.data == "show_help":
        await query.message.reply_text(HELP_TEXT, parse_mode="Markdown")
        
    elif query.data == "get_report":
        report = _chat_reports.get(chat_id)
        if report:
            await query.message.reply_text(
                f"📋 *Pre-filled NCRP Incident Report Narrative*\n\n"
                f"Copy and paste the box below into https://cybercrime.gov.in :\n\n"
                f"```\n{report.get('plain_text')}\n```",
                parse_mode="Markdown"
            )
        else:
            await query.message.reply_text("❌ No report found. Please submit a new description for analysis first.")
            
    elif query.data == "call_1930":
        await query.message.reply_text(
            "📞 *Indian National Cyber Crime Helpline: 1930*\n\n"
            "If you have lost money, dial *1930* immediately.\n"
            "Have the following details ready:\n"
            "1. Scammer's Phone Number\n"
            "2. Account / UPI details where money was transferred\n"
            "3. Date and Time of transaction\n"
            "4. Your bank details",
            parse_mode="Markdown"
        )
        
    elif query.data == "reset_session":
        # Clear local session
        session_id = session_store.create_session("telegram", meta={"chat_id": chat_id})
        _chat_sessions[chat_id] = session_id
        _chat_reports.pop(chat_id, None)
        await query.message.reply_text("🔁 *Session Reset.* Send me details of another message/call to analyze.")

async def city_risk_poller(application):
    """Background task to poll city risk stats and notify users of critical alerts."""
    import main
    
    # Map city -> last risk level
    last_states = {}
    
    # Initialize last states
    try:
        cities_data = main.city_cache or []
        for c in cities_data:
            last_states[c["city"]] = c["risk_level"]
    except Exception:
        pass
        
    while True:
        try:
            cities_data, _ = main.get_geo_caches()
            for city_info in cities_data:
                name = city_info["city"]
                risk = city_info["risk_level"]
                rings = city_info["active_fraud_rings"]
                
                prev_risk = last_states.get(name)
                # Risk changed to CRITICAL
                if prev_risk is not None and prev_risk != risk and risk == "CRITICAL":
                    # Send alert to all subscribers of this city
                    for cid, sub_city in list(_subscriptions.items()):
                        if sub_city.lower() == name.lower():
                            alert_msg = (
                                f"⚠️ *CRITICAL RISK ALERT: {name.upper()}* ⚠️\n\n"
                                f"Our geospatial dashboard has detected that the fraud risk level in *{name}* has jumped to *CRITICAL*.\n\n"
                                f"📈 *Active Coordinated Rings:* {rings}\n"
                                f"💡 *Advice:* Be extremely cautious of incoming calls claiming to be from customs, police, or CBI demanding 'digital arrest'."
                            )
                            await application.bot.send_message(
                                chat_id=cid,
                                text=alert_msg,
                                parse_mode="Markdown"
                            )
                last_states[name] = risk
        except Exception as e:
            log.warning("Error in city risk poller: %s", e)
            
        await asyncio.sleep(60)

def main_bot():
    """Starts the standalone long-polling bot process."""
    token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not token:
        log.error("TELEGRAM_BOT_TOKEN is not set in environment. Standalone bot cannot run.")
        print("Error: TELEGRAM_BOT_TOKEN is not set in environment.")
        return
        
    async def post_init(app) -> None:
        asyncio.create_task(city_risk_poller(app))

    req = HTTPXRequest(connect_timeout=30.0, read_timeout=30.0, write_timeout=30.0, pool_timeout=30.0)
    application = ApplicationBuilder().token(token).request(req).post_init(post_init).build()
    
    # Command handlers
    application.add_handler(CommandHandler("start", start))
    application.add_handler(CommandHandler("help", help_cmd))
    application.add_handler(CommandHandler("status", status_cmd))
    application.add_handler(CommandHandler("subscribe", subscribe))
    application.add_handler(CommandHandler("unsubscribe", unsubscribe))
    
    # Callback query and message handlers
    application.add_handler(CallbackQueryHandler(button_callback))
    application.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, process_message))
    
    log.info("Starting Telegram Bot long polling...")
    application.run_polling()

if __name__ == "__main__":
    main_bot()
