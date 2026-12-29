from database import get_connection
from uuid import uuid4
from psycopg.types.json import Jsonb


# ==================================================
# CREATE AND UPDATE TABLES
# ==================================================

def create_history_tables():

    with get_connection() as conn:
        with conn.cursor() as cursor:

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS call_history (
                    call_id VARCHAR(50) PRIMARY KEY,
                    intent TEXT,
                    order_id VARCHAR(20),
                    verified BOOLEAN DEFAULT FALSE,
                    resolution TEXT,
                    language VARCHAR(30),
                    summary TEXT,
                    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    ended_at TIMESTAMP
                );
            """)

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS call_transcripts (
                    id SERIAL PRIMARY KEY,
                    call_id VARCHAR(50)
                        REFERENCES call_history(call_id),
                    speaker VARCHAR(30) NOT NULL,
                    message TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS tool_events (
                    id SERIAL PRIMARY KEY,
                    call_id VARCHAR(50)
                        REFERENCES call_history(call_id),
                    tool_name VARCHAR(100) NOT NULL,
                    success BOOLEAN,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)

            # Safely add new columns to existing table

            cursor.execute("""
                ALTER TABLE call_history
                ADD COLUMN IF NOT EXISTS sentiment TEXT;
            """)

            cursor.execute("""
                ALTER TABLE call_history
                ADD COLUMN IF NOT EXISTS settings_snapshot JSONB;
            """)

            # Improve history retrieval performance

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_history_started
                ON call_history(started_at DESC);
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_transcripts_call
                ON call_transcripts(call_id, created_at, id);
            """)

            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_tools_call
                ON tool_events(call_id, created_at, id);
            """)


# ==================================================
# START CALL
# ==================================================

def start_call(language="English", settings=None):

    call_id = str(uuid4())

    with get_connection() as conn:
        with conn.cursor() as cursor:

            cursor.execute("""
                INSERT INTO call_history (
                    call_id,
                    language,
                    settings_snapshot
                )
                VALUES (%s, %s, %s);
            """, (
                call_id,
                language,
                Jsonb(settings) if settings is not None else None
            ))

    return call_id


# ==================================================
# SAVE CUSTOMER / ARIA MESSAGE
# ==================================================

def save_message(call_id, speaker, message):

    if not call_id or not speaker or not message:
        return

    with get_connection() as conn:
        with conn.cursor() as cursor:

            cursor.execute("""
                INSERT INTO call_transcripts
                (call_id, speaker, message)
                VALUES (%s, %s, %s);
            """, (call_id, speaker, message))


# ==================================================
# SAVE TOOL USAGE
# ==================================================

def log_tool(call_id, tool_name, success):

    if not call_id or not tool_name:
        return

    with get_connection() as conn:
        with conn.cursor() as cursor:

            cursor.execute("""
                INSERT INTO tool_events
                (call_id, tool_name, success)
                VALUES (%s, %s, %s);
            """, (call_id, tool_name, success))


# ==================================================
# UPDATE CALL DETAILS
# ==================================================

def update_call(
    call_id,
    intent=None,
    order_id=None,
    verified=None,
    resolution=None,
    sentiment=None,
    language=None
):

    with get_connection() as conn:
        with conn.cursor() as cursor:

            cursor.execute("""
                UPDATE call_history
                SET intent = COALESCE(%s, intent),
                    order_id = COALESCE(%s, order_id),
                    verified = COALESCE(%s, verified),
                    resolution = COALESCE(%s, resolution),
                    sentiment = COALESCE(%s, sentiment),
                    language = COALESCE(%s, language)
                WHERE call_id = %s;
            """, (
                intent,
                order_id,
                verified,
                resolution,
                sentiment,
                language,
                call_id
            ))


# ==================================================
# END CALL
# ==================================================

def end_call(call_id, summary=None, sentiment=None):

    with get_connection() as conn:
        with conn.cursor() as cursor:

            cursor.execute("""
                UPDATE call_history
                SET summary = COALESCE(%s, summary),
                    sentiment = COALESCE(%s, sentiment),
                    ended_at = COALESCE(
                        ended_at,
                        CURRENT_TIMESTAMP
                    )
                WHERE call_id = %s;
            """, (
                summary,
                sentiment,
                call_id
            ))


# ==================================================
# READ REAL CALL HISTORY
# ==================================================

def get_call_history():

    with get_connection() as conn:
        with conn.cursor() as cursor:

            # 1. Retrieve calls, newest first

            cursor.execute("""
                SELECT
                    call_id,
                    intent,
                    order_id,
                    verified,
                    resolution,
                    language,
                    summary,
                    started_at,
                    ended_at,
                    sentiment,
                    settings_snapshot
                FROM call_history
                ORDER BY started_at DESC, call_id DESC;
            """)

            call_rows = cursor.fetchall()


            # 2. Retrieve conversation messages

            cursor.execute("""
                SELECT
                    id,
                    call_id,
                    speaker,
                    message,
                    created_at
                FROM call_transcripts
                ORDER BY created_at ASC, id ASC;
            """)

            transcript_rows = cursor.fetchall()


            # 3. Retrieve tool events

            cursor.execute("""
                SELECT
                    id,
                    call_id,
                    tool_name,
                    success,
                    created_at
                FROM tool_events
                ORDER BY created_at ASC, id ASC;
            """)

            tool_rows = cursor.fetchall()


    # ==============================================
    # ORGANIZE TRANSCRIPTS
    # ==============================================

    transcripts = {}

    for row in transcript_rows:

        (
            message_id,
            call_id,
            speaker,
            message,
            created_at
        ) = row

        transcripts.setdefault(call_id, []).append({
            "id": message_id,
            "role": speaker,
            "text": message,
            "timestamp": (
                created_at.isoformat()
                if created_at else None
            )
        })


    # ==============================================
    # ORGANIZE TOOL EVENTS
    # ==============================================

    tools = {}

    for row in tool_rows:

        (
            event_id,
            call_id,
            tool_name,
            success,
            created_at
        ) = row

        tools.setdefault(call_id, []).append({
            "id": event_id,
            "name": tool_name,
            "success": success,
            "timestamp": (
                created_at.isoformat()
                if created_at else None
            )
        })


    # ==============================================
    # BUILD FRONTEND RESPONSE
    # ==============================================

    calls = []

    for row in call_rows:

        (
            call_id,
            intent,
            order_id,
            verified,
            resolution,
            language,
            summary,
            started_at,
            ended_at,
            sentiment,
            settings_snapshot
        ) = row


        # Calculate completed call duration

        duration = None

        if started_at and ended_at:

            duration = max(
                0,
                int(
                    (ended_at - started_at).total_seconds()
                )
            )


        calls.append({

            "id": call_id,

            "intent": intent,

            "orderId": order_id,

            "verified": verified,

            "resolution": resolution,

            "language": language,

            "summary": summary,

            "sentiment": sentiment,

            "settings": settings_snapshot,

            "startedAt": (
                started_at.isoformat()
                if started_at else None
            ),

            "endedAt": (
                ended_at.isoformat()
                if ended_at else None
            ),

            "durationSeconds": duration,

            "transcript": transcripts.get(
                call_id, []
            ),

            "tools": tools.get(
                call_id, []
            )
        })


    return calls


# ==================================================
# DIRECT TABLE INITIALIZATION
# ==================================================

if __name__ == "__main__":

    create_history_tables()

    print("Call history tables ready.")