import os

import psycopg

from dotenv import load_dotenv

from orders import orders


load_dotenv()


# ==========================================
# DATABASE CONNECTION
# ==========================================

def get_connection():

    # --------------------------------------
    # PRODUCTION / HOSTED DATABASE
    # --------------------------------------

    database_url = os.getenv("DATABASE_URL")

    if database_url:

        return psycopg.connect(database_url)


    # --------------------------------------
    # LOCAL POSTGRESQL DATABASE
    # --------------------------------------

    return psycopg.connect(

        host=os.getenv(
            "DB_HOST",
            "localhost"
        ),

        port=int(
            os.getenv(
                "DB_PORT",
                "5432"
            )
        ),

        dbname=os.getenv(
            "DB_NAME",
            "aria_db"
        ),

        user=os.getenv(
            "DB_USER",
            "postgres"
        ),

        password=os.getenv(
            "DB_PASSWORD"
        )

    )


# ==========================================
# CREATE ORDERS TABLE
# ==========================================

def create_tables():

    with get_connection() as conn:

        with conn.cursor() as cursor:

            cursor.execute("""

                CREATE TABLE IF NOT EXISTS orders (

                    order_id VARCHAR(20) PRIMARY KEY,

                    customer_name VARCHAR(100) NOT NULL,

                    phone_last4 VARCHAR(4) NOT NULL,

                    items TEXT[] NOT NULL,

                    amount INTEGER NOT NULL,

                    payment VARCHAR(20),

                    status VARCHAR(30) NOT NULL,

                    courier VARCHAR(100),

                    tracking VARCHAR(100),

                    expected_delivery TEXT,

                    delivered TEXT

                );

            """)


    print("Orders table ready.")


# ==========================================
# INSERT SIX MOCK ORDERS
# ==========================================

def seed_orders():

    with get_connection() as conn:

        with conn.cursor() as cursor:

            for order_id, order in orders.items():

                cursor.execute("""

                    INSERT INTO orders (

                        order_id,

                        customer_name,

                        phone_last4,

                        items,

                        amount,

                        payment,

                        status,

                        courier,

                        tracking,

                        expected_delivery,

                        delivered

                    )

                    VALUES (

                        %s, %s, %s, %s, %s, %s,

                        %s, %s, %s, %s, %s

                    )

                    ON CONFLICT (order_id)

                    DO NOTHING;

                """, (

                    order_id,

                    order["customer_name"],

                    order["phone_last4"],

                    order["items"],

                    order["amount"],

                    order["payment"],

                    order["status"],

                    order.get("courier"),

                    order.get("tracking"),

                    order.get("expected_delivery"),

                    order.get("delivered")

                ))


    print("Mock orders inserted.")

    print("Existing orders preserved.")


# ==========================================
# DISPLAY STORED ORDERS
# ==========================================

def show_orders():

    with get_connection() as conn:

        with conn.cursor() as cursor:

            cursor.execute("""

                SELECT

                    order_id,

                    customer_name,

                    status

                FROM orders

                ORDER BY order_id;

            """)


            rows = cursor.fetchall()


            for row in rows:

                print(row)


            print("Total orders:", len(rows))


# ==========================================
# MAIN PROGRAM
# ==========================================

if __name__ == "__main__":

    create_tables()

    seed_orders()

    show_orders()