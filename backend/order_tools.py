import re

from database import get_connection


# ==========================================
# COMMON ORDER ID NORMALIZATION
# ==========================================

def normalize_order_id(order_id):

    if order_id is None:
        return ""

    value = str(order_id).strip().upper()

    digit_words = {
        "ZERO": "0",
        "OH": "0",
        "ONE": "1",
        "TWO": "2",
        "THREE": "3",
        "FOUR": "4",
        "FIVE": "5",
        "SIX": "6",
        "SEVEN": "7",
        "EIGHT": "8",
        "NINE": "9"
    }

    tokens = re.findall(r"[A-Z]+|\d+", value)

    converted = [
        digit_words.get(token, token)
        for token in tokens
    ]

    value = "".join(converted)

    # Accept numbers without requiring the ORD prefix.
    # 107             -> ORD-107
    # one zero seven  -> ORD-107
    # ORD 107         -> ORD-107
    # ORD-107         -> ORD-107
    # O R D 107       -> ORD-107
    # ORDER 107       -> ORD-107

    match = re.fullmatch(
        r"(?:ORD|ORDER)?(\d+)",
        value
    )

    if match:
        return f"ORD-{match.group(1)}"

    return ""


# ==========================================
# COMMON PHONE DIGIT NORMALIZATION
# ==========================================

def normalize_phone_last4(phone_last4):

    if phone_last4 is None:
        return ""

    value = str(phone_last4).strip().upper()

    digit_words = {
        "ZERO": "0",
        "OH": "0",
        "ONE": "1",
        "TWO": "2",
        "THREE": "3",
        "FOUR": "4",
        "FIVE": "5",
        "SIX": "6",
        "SEVEN": "7",
        "EIGHT": "8",
        "NINE": "9"
    }

    tokens = re.findall(r"[A-Z]+|\d+", value)

    converted = [
        digit_words.get(token, token)
        for token in tokens
    ]

    value = "".join(converted)

    if re.fullmatch(r"\d{4}", value):
        return value

    return ""


# ==========================================
# TOOL 1: VERIFIED ORDER TRACKING
# ==========================================

def get_order_details(order_id, phone_last4):

    original_order_id = order_id

    order_id = normalize_order_id(order_id)
    phone_last4 = normalize_phone_last4(phone_last4)

    print(
        f"[ORDER TRACKING] Received: {original_order_id!r} "
        f"| Normalized: {order_id!r}",
        flush=True
    )

    if not order_id:
        return {
            "success": False,
            "message": (
                "I couldn't clearly recognize the order number. "
                "Please repeat only the order number, "
                "one digit at a time."
            )
        }

    if not phone_last4:
        return {
            "success": False,
            "message": (
                "Please provide exactly the last four digits "
                "of your registered phone number, "
                "one digit at a time."
            )
        }

    with get_connection() as conn:
        with conn.cursor() as cursor:

            cursor.execute("""
                SELECT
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
                WHERE order_id = %s
                AND phone_last4 = %s;
            """, (order_id, phone_last4))

            row = cursor.fetchone()

            if row is None:
                return {
                    "success": False,
                    "message": (
                        "Order not found or verification failed. "
                        "Please confirm the order number and "
                        "the last four digits of your registered "
                        "phone number."
                    )
                }

            return {
                "success": True,
                "customer_name": row[0],
                "items": row[1],
                "amount": row[2],
                "payment": row[3],
                "status": row[4],
                "courier": row[5],
                "tracking": row[6],
                "expected_delivery": row[7],
                "delivered": row[8]
            }


# ==========================================
# TOOL 2: PERSISTENT ORDER CANCELLATION
# ==========================================

def cancel_order(
    order_id,
    phone_last4,
    confirmed=False
):

    original_order_id = order_id

    order_id = normalize_order_id(order_id)
    phone_last4 = normalize_phone_last4(phone_last4)

    print(
        f"[ORDER CANCELLATION] Received: {original_order_id!r} "
        f"| Normalized: {order_id!r}",
        flush=True
    )

    if not order_id:
        return {
            "success": False,
            "message": (
                "I couldn't clearly recognize the order number. "
                "Please repeat only the order number, "
                "one digit at a time."
            )
        }

    if not phone_last4:
        return {
            "success": False,
            "message": (
                "Please provide exactly the last four digits "
                "of your registered phone number, "
                "one digit at a time."
            )
        }

    with get_connection() as conn:
        with conn.cursor() as cursor:

            cursor.execute("""
                SELECT status
                FROM orders
                WHERE order_id = %s
                AND phone_last4 = %s
                FOR UPDATE;
            """, (order_id, phone_last4))

            row = cursor.fetchone()

            if row is None:
                return {
                    "success": False,
                    "message": (
                        "Order not found or verification failed. "
                        "Please confirm the order number and "
                        "the last four digits of your registered "
                        "phone number."
                    )
                }

            status = row[0]

            if status != "Processing":
                return {
                    "success": False,
                    "message": (
                        f"Cancellation not allowed. "
                        f"Current status: {status}."
                    )
                }

            if confirmed is not True:
                return {
                    "success": False,
                    "confirmation_required": True,
                    "message": (
                        "The order is eligible. Please confirm "
                        "that you want to cancel it."
                    )
                }

            cursor.execute("""
                UPDATE orders
                SET status = 'Cancelled'
                WHERE order_id = %s
                AND phone_last4 = %s
                AND status = 'Processing';
            """, (order_id, phone_last4))

            return {
                "success": True,
                "order_id": order_id,
                "status": "Cancelled",
                "message": "Order cancelled successfully."
            }


# ==========================================
# TOOL 3: SIMULATED HUMAN TRANSFER
# ==========================================

def transfer_to_human(reason):

    reason = str(reason).strip()

    if not reason:
        return {
            "success": False,
            "message": "A transfer reason is required."
        }

    return {
        "success": True,
        "transfer_requested": True,
        "reason": reason,
        "message": (
            "Simulated handoff requested. "
            "No real human has joined."
        )
    }