from fastapi import APIRouter, HTTPException

from pydantic import BaseModel

from database import get_connection


router = APIRouter(
    prefix="/shops",
    tags=["Printing Shops"]
)


# =========================================================
# SHOP MODEL
# =========================================================

class ShopCreate(BaseModel):

    shop_name: str

    owner_name: str

    phone: str

    email: str | None = None

    address: str

    city: str

    latitude: float | None = None

    longitude: float | None = None

    bw_price: float = 1.0

    color_price: float = 5.0

    duplex_price: float = 1.5

    binding_available: bool = False

    lamination_available: bool = False

    scanning_available: bool = False

    photocopy_available: bool = True

    open_time: str | None = None

    close_time: str | None = None

    is_open: bool = True


# =========================================================
# CREATE SHOP
# =========================================================

@router.post("")
@router.post("/")
def create_shop(shop: ShopCreate):

    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        INSERT INTO shops (

            shop_name,
            owner_name,
            phone,
            email,
            address,
            city,
            latitude,
            longitude,
            bw_price,
            color_price,
            duplex_price,
            binding_available,
            lamination_available,
            scanning_available,
            photocopy_available,
            open_time,
            close_time,
            is_open

        )

        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (

        shop.shop_name,

        shop.owner_name,

        shop.phone,

        shop.email,

        shop.address,

        shop.city,

        shop.latitude,

        shop.longitude,

        shop.bw_price,

        shop.color_price,

        shop.duplex_price,

        int(shop.binding_available),

        int(shop.lamination_available),

        int(shop.scanning_available),

        int(shop.photocopy_available),

        shop.open_time,

        shop.close_time,

        int(shop.is_open)

    ))


    shop_id = cursor.lastrowid


    connection.commit()

    connection.close()


    return {

        "success": True,

        "message": "Printing shop registered successfully.",

        "shop_id": shop_id

    }


# =========================================================
# GET ALL SHOPS
# =========================================================

@router.get("")
@router.get("/")
def get_shops():

    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        SELECT *
        FROM shops
        ORDER BY id DESC
    """)


    shops = cursor.fetchall()


    connection.close()


    return {

        "success": True,

        "count": len(shops),

        "shops": [
            dict(shop)
            for shop in shops
        ]

    }


# =========================================================
# GET SINGLE SHOP
# =========================================================

@router.get("/{shop_id}")
def get_shop(shop_id: int):

    connection = get_connection()

    cursor = connection.cursor()


    cursor.execute("""
        SELECT *
        FROM shops
        WHERE id = ?
    """, (shop_id,))


    shop = cursor.fetchone()


    connection.close()


    if not shop:

        raise HTTPException(
            status_code=404,
            detail="Printing shop not found."
        )


    return {

        "success": True,

        "shop": dict(shop)

    }