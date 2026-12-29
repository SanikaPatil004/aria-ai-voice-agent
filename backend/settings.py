from database import get_connection


# ==========================================
# DEFAULT MANAGER SETTINGS
# ==========================================

DEFAULT_SETTINGS = {
    "language": "auto",

    "voice": "voice_1",

    "speed": 1.0,

    "tone": "friendly",

    "response_length": "short",

    "instructions": (
        "Be helpful, polite and professional. "
        "Never reveal customer information before verification. "
        "Ask for confirmation before cancelling an order."
    ),

    "allow_voice_change": True
}


# ==========================================
# NORMALIZE LANGUAGE
# ==========================================

def normalize_language(value):

    value = str(value or "").strip().lower()

    aliases = {
        "auto": "auto",
        "auto detect": "auto",
        "auto-detect": "auto",
        "automatic": "auto",

        "english": "english",
        "en": "english",

        "hindi": "hindi",
        "hi": "hindi",

        "hinglish": "hinglish"
    }

    if value not in aliases:

        raise ValueError("Invalid language")

    return aliases[value]


# ==========================================
# NORMALIZE VOICE
# ==========================================

def normalize_voice(value):

    value = str(value or "").strip().lower()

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

        # Compatibility with the previous
        # primary female voice.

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

    if value not in aliases:

        raise ValueError(
            "Invalid voice. Choose Aria Voice 1 "
            "or Aria Voice 2."
        )

    return aliases[value]


# ==========================================
# NORMALIZE TONE
# ==========================================

def normalize_tone(value):

    value = str(value or "").strip().lower()

    allowed_tones = (
        "friendly",
        "professional",
        "empathetic"
    )

    if value not in allowed_tones:

        raise ValueError("Invalid tone")

    return value


# ==========================================
# NORMALIZE RESPONSE LENGTH
# ==========================================

def normalize_response_length(value):

    value = str(value or "").strip().lower()

    allowed_lengths = (
        "short",
        "detailed"
    )

    if value not in allowed_lengths:

        raise ValueError("Invalid response length")

    return value


# ==========================================
# NORMALIZE COMPLETE SETTINGS
# ==========================================

def normalize_settings(data):

    settings = {
        **DEFAULT_SETTINGS,
        **data
    }


    # --------------------------------------
    # Language
    # --------------------------------------

    settings["language"] = normalize_language(
        settings["language"]
    )


    # --------------------------------------
    # Voice
    # --------------------------------------

    settings["voice"] = normalize_voice(
        settings["voice"]
    )


    # --------------------------------------
    # Speaking speed
    # --------------------------------------

    try:

        settings["speed"] = float(
            settings["speed"]
        )

    except (TypeError, ValueError):

        raise ValueError(
            "Speed must be a number"
        )


    if not 0.7 <= settings["speed"] <= 1.3:

        raise ValueError(
            "Speed must be between 0.7 and 1.3"
        )


    # --------------------------------------
    # Conversation tone
    # --------------------------------------

    settings["tone"] = normalize_tone(
        settings["tone"]
    )


    # --------------------------------------
    # Response length
    # --------------------------------------

    settings["response_length"] = (
        normalize_response_length(
            settings["response_length"]
        )
    )


    # --------------------------------------
    # Custom instructions
    # --------------------------------------

    if not isinstance(
        settings["instructions"],
        str
    ):

        raise ValueError(
            "Instructions must be text"
        )


    settings["instructions"] = (
        settings["instructions"].strip()
    )


    # --------------------------------------
    # Voice switching permission
    # --------------------------------------

    if not isinstance(
        settings["allow_voice_change"],
        bool
    ):

        raise ValueError(
            "Invalid voice switching setting"
        )


    # Return only supported database fields.
    # This prevents unexpected request fields
    # from affecting SQL parameter order.

    return {
        "language": settings["language"],

        "voice": settings["voice"],

        "speed": settings["speed"],

        "tone": settings["tone"],

        "response_length":
            settings["response_length"],

        "instructions": settings["instructions"],

        "allow_voice_change":
            settings["allow_voice_change"]
    }


# ==========================================
# CREATE SETTINGS TABLE
# ==========================================

def create_settings_table():

    conn = get_connection()

    try:

        with conn.cursor() as cur:

            cur.execute("""
                CREATE TABLE IF NOT EXISTS manager_settings (

                    id INTEGER PRIMARY KEY DEFAULT 1,

                    language VARCHAR(30) NOT NULL,

                    voice VARCHAR(30) NOT NULL,

                    speed FLOAT NOT NULL,

                    tone VARCHAR(30) NOT NULL,

                    response_length VARCHAR(30) NOT NULL,

                    instructions TEXT NOT NULL,

                    allow_voice_change BOOLEAN NOT NULL,

                    CHECK (id = 1)
                )
            """)


            # Insert default settings only when
            # the manager settings do not exist.
            #
            # Existing settings are not overwritten.

            cur.execute("""
                INSERT INTO manager_settings (

                    id,

                    language,

                    voice,

                    speed,

                    tone,

                    response_length,

                    instructions,

                    allow_voice_change
                )

                VALUES (
                    1,
                    %s,
                    %s,
                    %s,
                    %s,
                    %s,
                    %s,
                    %s
                )

                ON CONFLICT (id) DO NOTHING
            """, tuple(DEFAULT_SETTINGS.values()))


        conn.commit()


    except Exception:

        conn.rollback()

        raise


    finally:

        conn.close()


# ==========================================
# GET SETTINGS FROM POSTGRESQL
# ==========================================

def get_settings():

    conn = get_connection()

    try:

        with conn.cursor() as cur:

            cur.execute("""
                SELECT

                    language,

                    voice,

                    speed,

                    tone,

                    response_length,

                    instructions,

                    allow_voice_change

                FROM manager_settings

                WHERE id = 1
            """)


            row = cur.fetchone()


            if not row:

                return DEFAULT_SETTINGS.copy()


            # Convert PostgreSQL row into
            # a Python dictionary.

            settings = dict(
                zip(
                    DEFAULT_SETTINGS.keys(),
                    row
                )
            )


            # Handle existing records created before
            # Aria's new two-female-voice system.
            #
            # Do not convert the old male voice
            # into the new alternative female voice.

            old_voice = str(

                settings.get("voice") or ""

            ).strip().lower()


            if old_voice in (

                "male",

                "aarav"

            ):

                settings["voice"] = (

                    DEFAULT_SETTINGS["voice"]

                )


            # Existing "female" and "aria" values
            # are safely mapped to Voice 1 by
            # normalize_settings().

            return normalize_settings(settings)


    finally:

        conn.close()


# ==========================================
# UPDATE SETTINGS IN POSTGRESQL
# ==========================================

def update_settings(data):

    if not isinstance(data, dict):

        raise ValueError(
            "Settings must be a dictionary"
        )


    # Validate and normalize incoming values.

    settings = normalize_settings(data)


    conn = get_connection()

    try:

        with conn.cursor() as cur:

            cur.execute("""
                INSERT INTO manager_settings (

                    id,

                    language,

                    voice,

                    speed,

                    tone,

                    response_length,

                    instructions,

                    allow_voice_change
                )

                VALUES (
                    1,
                    %s,
                    %s,
                    %s,
                    %s,
                    %s,
                    %s,
                    %s
                )

                ON CONFLICT (id) DO UPDATE SET

                    language =
                        EXCLUDED.language,

                    voice =
                        EXCLUDED.voice,

                    speed =
                        EXCLUDED.speed,

                    tone =
                        EXCLUDED.tone,

                    response_length =
                        EXCLUDED.response_length,

                    instructions =
                        EXCLUDED.instructions,

                    allow_voice_change =
                        EXCLUDED.allow_voice_change
            """, tuple(settings.values()))


        conn.commit()


        # Return exactly what was saved.

        return settings


    except Exception:

        conn.rollback()

        raise


    finally:

        conn.close()


# ==========================================
# RESET SETTINGS
# ==========================================

def reset_settings():

    # Restore all seven default settings
    # without deleting the PostgreSQL table.

    return update_settings(
        DEFAULT_SETTINGS.copy()
    )