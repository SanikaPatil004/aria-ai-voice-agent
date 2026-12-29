import os
import json
import logging

from uuid import uuid4

from dotenv import load_dotenv, find_dotenv

from flask import Flask, jsonify, request
from flask_cors import CORS

from livekit import api

from database import create_tables, get_connection

from call_history import (
    create_history_tables,
    get_call_history
)

from settings import (
    create_settings_table,
    get_settings,
    update_settings,
    reset_settings
)


# ==================================================
# ENVIRONMENT CONFIGURATION
# ==================================================

ENV_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    ".env.saved"
)

load_dotenv(
    ENV_PATH,
    override=True
)


# ==================================================
# FLASK APPLICATION
# ==================================================

app = Flask(__name__)

CORS(app)

logger = logging.getLogger("aria-backend")


# ==================================================
# HELPER FUNCTIONS
# ==================================================

def normalize_voice(value, default="voice_1"):

    value = str(value or default).strip().lower()

    aliases = {

        # Aria's primary female voice.

        "voice_1": "voice_1",

        "voice 1": "voice_1",

        "voice1": "voice_1",

        "voice one": "voice_1",

        "first voice": "voice_1",

        "primary": "voice_1",

        "primary voice": "voice_1",

        "default voice": "voice_1",

        "aria": "voice_1",

        "aria voice 1": "voice_1",

        "aria - voice 1": "voice_1",

        # Compatibility with the old
        # primary female voice setting.

        "female": "voice_1",


        # Aria's alternative female voice.

        "voice_2": "voice_2",

        "voice 2": "voice_2",

        "voice2": "voice_2",

        "voice two": "voice_2",

        "second voice": "voice_2",

        "alternative": "voice_2",

        "alternative voice": "voice_2",

        "alternate voice": "voice_2",

        "other voice": "voice_2",

        "aria voice 2": "voice_2",

        "aria - voice 2": "voice_2"

    }

    return aliases.get(value, default)


def normalize_language(value, default="auto"):

    value = str(value or default).strip().lower()

    aliases = {

        "english": "english",

        "en": "english",

        "hindi": "hindi",

        "hi": "hindi",

        "hinglish": "hinglish",

        "auto": "auto",

        "auto detect": "auto",

        "auto-detect": "auto",

        "automatic": "auto"

    }

    return aliases.get(value, default)


def normalize_boolean(value, default=True):

    if isinstance(value, bool):

        return value

    if isinstance(value, str):

        value = value.strip().lower()

        if value in ("true", "1", "yes"):

            return True

        if value in ("false", "0", "no"):

            return False

    if isinstance(value, int) and value in (0, 1):

        return bool(value)

    return default


def normalize_speed(value):

    try:

        speed = float(value)

        return max(0.7, min(1.3, speed))

    except (ValueError, TypeError):

        return 1.0


# ==================================================
# HOME API
# ==================================================

@app.get("/")
def home():

    return jsonify({

        "message": "Aria Backend API is running",

        "status": "success"

    }), 200


# ==================================================
# MANAGER SETTINGS API
# ==================================================

@app.get("/api/settings")
def read_manager_settings():

    try:

        return jsonify(get_settings()), 200

    except Exception as error:

        logger.exception("Unable to read manager settings")

        return jsonify({

            "error": str(error)

        }), 500


@app.put("/api/settings")
def save_manager_settings():

    try:

        data = request.get_json(silent=True)

        if not isinstance(data, dict):

            return jsonify({

                "error": "Invalid request body"

            }), 400


        updated = update_settings(data)


        return jsonify({

            "message": "Settings saved successfully",

            "settings": updated

        }), 200


    except (ValueError, TypeError) as error:

        return jsonify({

            "error": str(error)

        }), 400


    except Exception as error:

        logger.exception("Unable to save manager settings")

        return jsonify({

            "error": str(error)

        }), 500


@app.post("/api/settings/reset")
def reset_manager_settings():

    try:

        settings = reset_settings()

        return jsonify({

            "message": "Settings reset successfully",

            "settings": settings

        }), 200


    except Exception as error:

        logger.exception("Unable to reset manager settings")

        return jsonify({

            "error": str(error)

        }), 500


# ==================================================
# ORDERS API
# ==================================================

@app.get("/api/orders")
def read_orders():

    try:

        with get_connection() as connection:

            with connection.cursor() as cursor:

                cursor.execute("""
                    SELECT
                        order_id,
                        customer_name,
                        items,
                        amount,
                        payment,
                        status,
                        courier,
                        tracking,
                        expected_delivery,
                        delivered
                    FROM orders
                    ORDER BY order_id
                """)

                rows = cursor.fetchall()


        orders = []

        for row in rows:

            orders.append({

                "order_id": row[0],

                "customer_name": row[1],

                "items": row[2],

                "amount": row[3],

                "payment": row[4],

                "status": row[5],

                "courier": row[6],

                "tracking": row[7],

                "expected_delivery": row[8],

                "delivered": row[9]

            })


        return jsonify({

            "success": True,

            "orders": orders

        }), 200


    except Exception as error:

        logger.exception("Unable to read orders")

        return jsonify({

            "success": False,

            "error": str(error)

        }), 500


# ==================================================
# CALL HISTORY API
# ==================================================

@app.get("/api/history")
def read_call_history():

    try:

        calls = get_call_history()


        return jsonify({

            "success": True,

            "total": len(calls),

            "calls": calls

        }), 200


    except Exception as error:

        logger.exception("Unable to read call history")

        return jsonify({

            "success": False,

            "error": str(error)

        }), 500


# ==================================================
# LIVEKIT TOKEN API
# ==================================================

@app.post("/api/livekit/token")
def create_livekit_token():

    try:

        data = request.get_json(silent=True)


        if data is None:

            data = {}


        if not isinstance(data, dict):

            return jsonify({

                "success": False,

                "error": "Invalid request body"

            }), 400


        # ------------------------------------------
        # Secure LiveKit credentials
        # ------------------------------------------

        livekit_url = os.getenv("LIVEKIT_URL")

        api_key = os.getenv("LIVEKIT_API_KEY")

        api_secret = os.getenv("LIVEKIT_API_SECRET")


        if not all((livekit_url, api_key, api_secret)):

            logger.error("LiveKit credentials are missing")

            return jsonify({

                "success": False,

                "error": (
                    "LiveKit credentials are not configured."
                )

            }), 500


        # ------------------------------------------
        # Read manager settings from PostgreSQL
        # ------------------------------------------

        settings = get_settings() or {}


        # ------------------------------------------
        # Manager default Aria voice
        # ------------------------------------------

        manager_voice = normalize_voice(

            settings.get(

                "default_voice",

                settings.get(

                    "voice",

                    "voice_1"

                )

            ),

            "voice_1"

        )


        # ------------------------------------------
        # Manager default language
        # ------------------------------------------

        manager_language = normalize_language(

            settings.get(

                "default_language",

                settings.get(

                    "language",

                    "auto"

                )

            )

        )


        # ------------------------------------------
        # Manager voice-change permission
        # ------------------------------------------

        allow_voice_change = normalize_boolean(

            settings.get(

                "allow_voice_change",

                True

            )

        )


        # ------------------------------------------
        # Customer Aria voice preference
        # ------------------------------------------

        customer_voice = normalize_voice(

            data.get("voice"),

            manager_voice

        )


        # ------------------------------------------
        # Customer language preference
        # ------------------------------------------

        customer_language = normalize_language(

            data.get("language"),

            manager_language

        )


        # ------------------------------------------
        # Apply manager voice permission
        # ------------------------------------------

        # If switching is enabled, the customer
        # can select either available Aria voice.
        #
        # Otherwise, always use the manager's
        # selected default voice.

        if allow_voice_change:

            selected_voice = customer_voice

        else:

            selected_voice = manager_voice


        # ------------------------------------------
        # Apply manager language restriction
        # ------------------------------------------

        if manager_language in (

            "english",

            "hindi",

            "hinglish"

        ):

            selected_language = manager_language

        else:

            selected_language = customer_language


        # ------------------------------------------
        # Unique room and participant identity
        # ------------------------------------------

        unique_id = uuid4().hex

        room_name = f"aria-room-{unique_id}"

        participant_identity = f"customer-{unique_id}"


        # ------------------------------------------
        # Agent configuration
        # ------------------------------------------

        # The assistant identity remains Aria.
        #
        # Only the selected female voice changes.
        #
        # voice_1 = Primary Aria voice
        # voice_2 = Alternative Aria voice

        agent_configuration = {

            "voice": selected_voice,

            "language": selected_language,

            "speed": normalize_speed(

                settings.get("speed", 1.0)

            ),

            "tone": str(

                settings.get("tone", "friendly")

            ).strip().lower(),

            "response_length": str(

                settings.get(

                    "response_length",

                    "short"

                )

            ).strip().lower(),

            "custom_instructions": str(

                settings.get(

                    "custom_instructions",

                    settings.get(

                        "instructions",

                        ""

                    )

                ) or ""

            ),

            "allow_voice_change": allow_voice_change

        }


        agent_metadata = json.dumps(

            agent_configuration,

            ensure_ascii=False

        )


        # ------------------------------------------
        # Generate LiveKit access token
        # ------------------------------------------

        token = (

            api.AccessToken(api_key, api_secret)

            .with_identity(participant_identity)

            .with_name("Aura Skincare Customer")

            .with_grants(

                api.VideoGrants(

                    room_join=True,

                    room=room_name,

                    can_publish=True,

                    can_subscribe=True,

                    can_publish_data=True

                )

            )

            .with_room_config(

                api.RoomConfiguration(

                    agents=[

                        api.RoomAgentDispatch(

                            agent_name="aria-support",

                            metadata=agent_metadata

                        )

                    ]

                )

            )

            .to_jwt()

        )


        # ------------------------------------------
        # Log selected configuration
        # ------------------------------------------

        logger.info(

            "LiveKit token created for %s",

            room_name

        )

        logger.info(

            "Assistant: Aria | Voice: %s | Language: %s",

            selected_voice,

            selected_language

        )

        logger.info(

            "Customer voice switching allowed: %s",

            allow_voice_change

        )


        # ------------------------------------------
        # Return connection information
        # ------------------------------------------

        return jsonify({

            "success": True,

            "token": token,

            "url": livekit_url,

            "room": room_name,

            "voice": selected_voice,

            "language": selected_language,

            "allow_voice_change": allow_voice_change

        }), 200


    except Exception:

        logger.exception("Failed to generate LiveKit token")


        return jsonify({

            "success": False,

            "error": (

                "Unable to connect to Aria. "

                "Please try again."

            )

        }), 500


# ==================================================
# DATABASE INITIALIZATION
# ==================================================

def initialize_database():

    create_tables()

    create_history_tables()

    create_settings_table()

    logger.info("Aria database initialized")


# ==================================================
# START FLASK APPLICATION
# ==================================================

if __name__ == "__main__":

    initialize_database()


    host = os.getenv(

        "FLASK_HOST",

        "127.0.0.1"

    )


    port = int(

        os.getenv(

            "PORT",

            "5000"

        )

    )


    debug = normalize_boolean(

        os.getenv(

            "FLASK_DEBUG",

            "false"

        ),

        False

    )


    app.run(

        host=host,

        port=port,

        debug=debug

    )