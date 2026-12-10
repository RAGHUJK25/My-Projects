import sqlite3


DATABASE_NAME = "printwise.db"


def get_connection():

    connection = sqlite3.connect(
        DATABASE_NAME
    )

    connection.row_factory = sqlite3.Row

    return connection


def create_tables():

    connection = get_connection()

    cursor = connection.cursor()


    # =====================================================
    # PRINTING SHOPS TABLE
    # =====================================================

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS shops (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            shop_name TEXT NOT NULL,

            owner_name TEXT NOT NULL,

            phone TEXT NOT NULL,

            email TEXT,

            address TEXT NOT NULL,

            city TEXT NOT NULL,

            latitude REAL,

            longitude REAL,

            bw_price REAL DEFAULT 1.0,

            color_price REAL DEFAULT 5.0,

            duplex_price REAL DEFAULT 1.5,

            binding_available INTEGER DEFAULT 0,

            lamination_available INTEGER DEFAULT 0,

            scanning_available INTEGER DEFAULT 0,

            photocopy_available INTEGER DEFAULT 1,

            open_time TEXT,

            close_time TEXT,

            is_open INTEGER DEFAULT 1,

            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP

        )
    """)


    connection.commit()

    connection.close()


if __name__ == "__main__":

    create_tables()

    print(
        "PrintWise AI database initialized successfully."
    )