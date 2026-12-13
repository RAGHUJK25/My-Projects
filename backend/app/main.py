import asyncio, json, os, math, uuid, shutil, re
import base64, hashlib, hmac, logging, smtplib, ssl
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, BackgroundTasks, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy import bindparam, inspect, text
from sqlalchemy.orm import Session
from urllib.parse import urlsplit
from urllib.error import HTTPError, URLError
from urllib.request import Request as URLRequest, urlopen
from sqlalchemy.exc import SQLAlchemyError
from dotenv import load_dotenv
from .database import Base, engine, get_db, SessionLocal
from .models import User, Shop, ShopImage, Document, Order, Notification, Payment, PasswordResetToken
from .schemas import RegisterIn, LoginIn, ForgotPasswordIn, ResetPasswordIn, ShopUpdate, OrderIn, AssistantChatIn, ProfileUpdate, RazorpayOrderIn, RazorpayVerifyIn
from .security import hash_password, verify_password, create_token, current_user, require_role
from .pdf_service import analyse_pdf
from .document_service import convert_document

logger=logging.getLogger("printwise.notifications")
load_dotenv()
DEMO_OWNER_EMAILS=("demo1@printwise.local","demo2@printwise.local","demo3@printwise.local")
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR") or "uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
SHOP_IMAGE_DIR = UPLOAD_DIR / "shop-images"
SHOP_IMAGE_DIR.mkdir(parents=True, exist_ok=True)
Base.metadata.create_all(bind=engine)

def migrate_shop_owner_uniqueness():
    shop_table=Base.metadata.tables[Shop.__tablename__]
    inspector=inspect(engine)
    unique_owner_constraints=[
        constraint for constraint in inspector.get_unique_constraints("shops")
        if constraint.get("column_names")==["owner_id"]
    ]
    unique_owner_indexes=[
        index for index in inspector.get_indexes("shops")
        if index.get("unique") and index.get("column_names")==["owner_id"]
    ]
    if not unique_owner_constraints and not unique_owner_indexes:
        return
    if engine.dialect.name=="sqlite":
        temp_name="shops_multi_owner_migration"
        temp_table=shop_table.to_metadata(Base.metadata,name=temp_name)
        try:
            with engine.connect() as connection:
                connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
                connection.commit()
                try:
                    with connection.begin():
                        if inspect(connection).has_table(temp_name):
                            connection.exec_driver_sql(f'DROP TABLE "{temp_name}"')
                        temp_table.create(connection)
                        columns=", ".join(f'"{column.name}"' for column in shop_table.columns)
                        connection.exec_driver_sql(
                            f'INSERT INTO "{temp_name}" ({columns}) SELECT {columns} FROM "shops"'
                        )
                        connection.exec_driver_sql('DROP TABLE "shops"')
                        connection.exec_driver_sql(
                            f'ALTER TABLE "{temp_name}" RENAME TO "shops"'
                        )
                        for index in temp_table.indexes:
                            if index.name and index.name!="ix_shops_owner_id":
                                connection.exec_driver_sql(
                                    f'DROP INDEX "{index.name}"'
                                )
                        owner_index=next(
                            (index for index in shop_table.indexes
                             if index.name=="ix_shops_owner_id"),
                            None
                        )
                        if owner_index:
                            owner_index.create(connection,checkfirst=True)
                finally:
                    if connection.in_transaction():
                        connection.rollback()
                    connection.exec_driver_sql("PRAGMA foreign_keys=ON")
                    connection.commit()
        finally:
            Base.metadata.remove(temp_table)
        return
    with engine.begin() as connection:
        preparer=connection.dialect.identifier_preparer
        for constraint in unique_owner_constraints:
            name=constraint.get("name")
            if not name:
                raise RuntimeError("Cannot migrate an unnamed unique shops.owner_id constraint")
            connection.exec_driver_sql(
                f"ALTER TABLE shops DROP CONSTRAINT {preparer.quote(name)}"
            )
        for index in unique_owner_indexes:
            name=index.get("name")
            if name:
                connection.exec_driver_sql(f"DROP INDEX {preparer.quote(name)}")
        owner_index=next(
            (index for index in shop_table.indexes if index.name=="ix_shops_owner_id"),
            None
        )
        if owner_index:
            owner_index.create(connection,checkfirst=True)

with engine.begin() as connection:
    user_columns={column["name"] for column in inspect(engine).get_columns("users")}
    shop_columns={column["name"] for column in inspect(engine).get_columns("shops")}
    if "image_path" not in user_columns:
        connection.exec_driver_sql("ALTER TABLE users ADD COLUMN image_path VARCHAR(500)")
    if "image_path" not in shop_columns:
        connection.exec_driver_sql("ALTER TABLE shops ADD COLUMN image_path VARCHAR(500)")
    if "is_demo" not in shop_columns:
        connection.exec_driver_sql("ALTER TABLE shops ADD COLUMN is_demo BOOLEAN NOT NULL DEFAULT 0")
        connection.execute(text(
            "UPDATE shops SET is_demo = 1 WHERE owner_id IN "
            "(SELECT id FROM users WHERE email IN (:demo1, :demo2, :demo3))"
        ), dict(zip(("demo1", "demo2", "demo3"), DEMO_OWNER_EMAILS)))

migrate_shop_owner_uniqueness()

with engine.begin() as connection:
    demo_shop_ids="SELECT id FROM shops WHERE is_demo = 1"
    demo_order_ids=f"SELECT id FROM orders WHERE shop_id IN ({demo_shop_ids})"
    demo_owner_ids=list(connection.execute(text(
        f"SELECT owner_id FROM shops WHERE id IN ({demo_shop_ids})"
    )).scalars())
    owner_id_filter=bindparam("owner_ids", expanding=True)
    connection.execute(text(f"DELETE FROM payments WHERE order_id IN ({demo_order_ids})"))
    connection.execute(text(
        f"DELETE FROM notifications WHERE order_id IN ({demo_order_ids}) "
        "OR user_id IN :owner_ids"
    ).bindparams(owner_id_filter), {"owner_ids": demo_owner_ids})
    connection.execute(text(f"DELETE FROM orders WHERE shop_id IN ({demo_shop_ids})"))
    connection.execute(text(f"DELETE FROM shop_images WHERE shop_id IN ({demo_shop_ids})"))
    connection.execute(text(f"DELETE FROM shops WHERE id IN ({demo_shop_ids})"))
    connection.execute(text("DELETE FROM password_reset_tokens WHERE user_id IN :owner_ids")
                        .bindparams(owner_id_filter), {"owner_ids": demo_owner_ids})
    connection.execute(text("DELETE FROM users WHERE id IN :owner_ids")
                        .bindparams(owner_id_filter), {"owner_ids": demo_owner_ids})
    connection.exec_driver_sql("DELETE FROM directory_shops")
db=SessionLocal()
try:
    for shop in db.query(Shop).filter(Shop.image_path.is_not(None)).all():
        if not shop.image_path:
            continue
        legacy_image=UPLOAD_DIR/Path(shop.image_path).name
        migrated_image=SHOP_IMAGE_DIR/Path(shop.image_path).name
        if legacy_image.is_file() and not migrated_image.exists():
            shutil.move(str(legacy_image),str(migrated_image))
finally:
    db.close()
app = FastAPI(title="PrintWise AI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount(
    "/shop-images",
    StaticFiles(directory=str(SHOP_IMAGE_DIR)),
    name="shop-images",
)

def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)

def user_dict(u):
    return {"id":u.id,"name":u.name,"email":u.email,"role":u.role,
            "image_url":f"/shop-images/{Path(u.image_path).name}" if u.image_path else None}

def shop_dict(s, distance=None, estimate=None):
    images=[]
    if s.image_path:
        images.append({"id":"legacy","url":f"/shop-images/{Path(s.image_path).name}"})
    images.extend({"id":image.id,"url":f"/shop-images/{Path(image.image_path).name}"} for image in s.images)
    return {"id":s.id,"name":s.name,"address":s.address,"latitude":s.latitude,"longitude":s.longitude,
            "phone":s.phone,"rating":s.rating,"bw_price":s.bw_price,"color_price":s.color_price,
            "duplex_discount":s.duplex_discount,"services":[service.strip() for service in s.services.split(",") if service.strip()],"is_open":s.is_open,
            "images":images,"image_url":images[0]["url"] if images else None,
            "distance_km":round(distance,2) if distance is not None else None,
            "can_order":not s.is_demo,
            "source":"printwise",
            "estimated_cost":round(estimate,2) if estimate is not None else None}

def order_dict(o, db):
    shop=db.get(Shop,o.shop_id); doc=db.get(Document,o.document_id); customer=db.get(User,o.customer_id)
    payment=db.query(Payment).filter_by(order_id=o.id).first()
    return {"id":o.id,"order_code":o.order_code,"customer_name":customer.name if customer else "",
            "shop":shop.name if shop else "Shop","shop_id":o.shop_id,"document":doc.filename if doc else "",
            "page_count":doc.page_count if doc else 0,"copies":o.copies,"duplex":o.duplex,
            "color_mode":o.color_mode,"paper_size":o.paper_size,"binding":o.binding,
            "total_cost":o.total_cost,"status":o.status,"notes":o.notes,
            "payment_method":payment.method if payment else None,
            "payment_status":payment.status if payment else "not_due",
            "created_at":o.created_at.isoformat(),"updated_at":o.updated_at.isoformat()}

def add_notification(db,user_id,order_id,kind,title,message):
    db.add(Notification(user_id=user_id,order_id=order_id,kind=kind,title=title,message=message))

def send_gmail_notification(recipient,subject,body):
    username=os.getenv("SMTP_USERNAME","").strip()
    password=os.getenv("SMTP_APP_PASSWORD","").strip().replace(" ","")
    if not username or not password:
        logger.warning("Gmail notification skipped because SMTP_USERNAME or SMTP_APP_PASSWORD is not configured")
        return
    host=os.getenv("SMTP_HOST","smtp.gmail.com").strip()
    try:
        port=int(os.getenv("SMTP_PORT","587"))
    except ValueError:
        logger.error("Gmail notification skipped because SMTP_PORT is invalid")
        return
    if not host or not 1<=port<=65535:
        logger.error("Gmail notification skipped because SMTP_HOST or SMTP_PORT is invalid")
        return
    message=EmailMessage()
    message["Subject"]=subject
    message["From"]=os.getenv("SMTP_FROM","").strip() or username
    message["To"]=recipient
    message.set_content(body)
    try:
        if port==465:
            with smtplib.SMTP_SSL(host,port,context=ssl.create_default_context(),timeout=15) as server:
                server.login(username,password)
                server.send_message(message)
        else:
            with smtplib.SMTP(host,port,timeout=15) as server:
                server.starttls(context=ssl.create_default_context())
                server.login(username,password)
                server.send_message(message)
    except (OSError,smtplib.SMTPException):
        logger.exception("Gmail notification delivery failed")

def razorpay_credentials():
    key_id=os.getenv("RAZORPAY_KEY_ID","").strip()
    key_secret=os.getenv("RAZORPAY_KEY_SECRET","").strip()
    if not key_id.startswith("rzp_test_") or not key_secret:
        raise HTTPException(503,"Razorpay test payments are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env.")
    return key_id,key_secret

def razorpay_api_request(method,path,payload=None):
    key_id,key_secret=razorpay_credentials()
    body=json.dumps(payload).encode("utf-8") if payload is not None else None
    authorization=base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
    request=URLRequest(f"https://api.razorpay.com/v1/{path.lstrip('/')}",data=body,
        headers={"Authorization":f"Basic {authorization}","Content-Type":"application/json"},
        method=method)
    try:
        with urlopen(request,timeout=20) as response:
            data=json.loads(response.read())
    except HTTPError as exc:
        logger.warning("Razorpay API returned HTTP %s",exc.code)
        raise HTTPException(502,"Razorpay could not complete the payment request.") from exc
    except (URLError,TimeoutError) as exc:
        raise HTTPException(502,"Could not connect to Razorpay. Please try again.") from exc
    except json.JSONDecodeError as exc:
        raise HTTPException(502,"Razorpay returned an invalid response.") from exc
    if not isinstance(data,dict):
        raise HTTPException(502,"Razorpay returned an invalid response.")
    return data

def distance_km(a,b,c,d):
    r=6371
    p1,p2=math.radians(a),math.radians(c)
    return 2*r*math.asin(math.sqrt(math.sin((p2-p1)/2)**2+math.cos(p1)*math.cos(p2)*math.sin(math.radians(d-b)/2)**2))

def estimate(doc, shop, copies=1, duplex=False, mode="mixed"):
    color = doc.color_pages if mode in ("mixed","color") else 0
    bw = doc.bw_pages if mode in ("mixed","bw") else 0
    total = (color*shop.color_price + bw*shop.bw_price) * copies
    if duplex:
        total *= (1-shop.duplex_discount)
    return total

@app.get("/api/health")
def health(): return {"status":"ok","service":"PrintWise AI"}

@app.get("/api/notifications")
def list_notifications(user:User=Depends(current_user),db:Session=Depends(get_db)):
    items=db.query(Notification).filter_by(user_id=user.id).order_by(Notification.created_at.desc()).limit(50).all()
    unread_count=db.query(Notification).filter_by(user_id=user.id,read_at=None).count()
    return {"items":[{"id":item.id,"order_id":item.order_id,"kind":item.kind,"title":item.title,
                      "message":item.message,"created_at":item.created_at.isoformat(),
                      "is_read":item.read_at is not None} for item in items],
            "unread_count":unread_count,
            "gmail_configured":bool(os.getenv("SMTP_USERNAME","").strip() and os.getenv("SMTP_APP_PASSWORD","").strip())}

@app.patch("/api/notifications/{notification_id}/read")
def mark_notification_read(notification_id:int,user:User=Depends(current_user),db:Session=Depends(get_db)):
    item=db.query(Notification).filter_by(id=notification_id,user_id=user.id).first()
    if not item: raise HTTPException(404,"Notification not found")
    if item.read_at is None:
        item.read_at=utcnow()
        db.commit()
    return {"id":item.id,"is_read":True}

def _assistant_reply(role, messages):
    api_key=os.getenv("AI_API_KEY","").strip() or os.getenv("OPENAI_API_KEY","").strip()
    if not api_key:
        raise HTTPException(503,"The AI assistant is not configured. Set AI_API_KEY or OPENAI_API_KEY in backend/.env.")
    base_url=(os.getenv("AI_BASE_URL") or "https://api.openai.com/v1").rstrip("/")
    model=(os.getenv("AI_MODEL") or "gpt-4o-mini").strip()
    if urlsplit(base_url).scheme not in ("http","https") or not urlsplit(base_url).netloc:
        raise HTTPException(503,"AI_BASE_URL must be an HTTP or HTTPS provider API base URL.")
    role_label="shop owner" if role=="owner" else "customer"
    role_guidance={
        "customer":"Help customers with PDF analysis, colour and black-and-white downloads, print estimates and savings, shop discovery, and order placement or tracking.",
        "owner":"Help shop owners manage their own listing, shop photo, location, services, prices, and incoming print orders and status updates."
    }
    system_message={
        "role":"system",
        "content":(
            "You are PrintWise's polite, concise, role-aware printing-workflow assistant. "
            f"The signed-in user is a {role_label}. {role_guidance[role]} "
            "Answer every message courteously, including greetings such as hi, hello, and hlo, and thanks. "
            "Stay within PrintWise and printing-shop workflows. If asked something unrelated, respond politely "
            "that you specialize in PrintWise and offer relevant help. Never claim access to a user's PDF, account, "
            "live order, or shop data unless the user included that detail in the chat. Never ask for passwords, "
            "API keys, payment details, or the user's full document. Do not invent prices, shop availability, or order status."
        )
    }
    payload=json.dumps({
        "model":model,
        "messages":[system_message]+[item.model_dump() for item in messages],
        "temperature":0.4,
        "max_tokens":500
    }).encode("utf-8")
    request=URLRequest(
        f"{base_url}/chat/completions",
        data=payload,
        headers={"Authorization":f"Bearer {api_key}","Content-Type":"application/json"},
        method="POST"
    )
    try:
        with urlopen(request,timeout=35) as response:
            data=json.loads(response.read())
    except HTTPError as exc:
        if exc.code==401:
            raise HTTPException(
                502,
                "The AI provider rejected the configured API key. Check that AI_API_KEY or OPENAI_API_KEY "
                "belongs to the provider set in AI_BASE_URL, then restart the backend."
            ) from exc
        if exc.code==429:
            try:
                error_data=json.loads(exc.read())
            except (json.JSONDecodeError,UnicodeDecodeError):
                error_data={}
            provider_error=error_data.get("error") if isinstance(error_data,dict) else None
            provider_code=(provider_error.get("code") or provider_error.get("type")) if isinstance(provider_error,dict) else None
            if provider_code=="insufficient_quota":
                detail="The AI provider account has no available API quota. Check its billing, credits, and project spending limit."
            else:
                detail="The AI provider rate or usage limit was reached. Check its API limits and billing, then try again shortly."
            raise HTTPException(503,detail) from exc
        raise HTTPException(502,f"The AI provider returned HTTP {exc.code}.") from exc
    except URLError as exc:
        raise HTTPException(502,"Could not connect to the AI provider. Please try again later.") from exc
    except TimeoutError as exc:
        raise HTTPException(504,"The AI provider took too long to respond. Please try again.") from exc
    except json.JSONDecodeError as exc:
        raise HTTPException(502,"The AI provider returned an invalid response.") from exc
    if not isinstance(data,dict):
        raise HTTPException(502,"The AI provider returned an invalid response.")
    choices=data.get("choices")
    if not isinstance(choices,list) or not choices or not isinstance(choices[0],dict):
        raise HTTPException(502,"The AI provider returned no assistant response.")
    message=choices[0].get("message")
    content=message.get("content") if isinstance(message,dict) else None
    if not isinstance(content,str) or not content.strip():
        raise HTTPException(502,"The AI provider returned an empty assistant response.")
    return content.strip()

def _offline_assistant_reply(messages):
    text=next((item.content.lower() for item in reversed(messages) if item.role=="user"), "")
    if any(word in text for word in ("hi","hello","hlo","hey")):
        return "Offline PrintWise help: Hello! I can help with document previews, downloads, print estimates, nearby shops, and order updates."
    if any(word in text for word in ("download","pdf","file")):
        return "Offline PrintWise help: Upload your document, use View document to preview it, then download the print-ready or separated PDF from the analysis panel."
    if any(word in text for word in ("estimate","cost","saving","calculator")):
        return "Offline PrintWise help: Open the Print cost calculator to compare page counts, shop prices, and duplex savings."
    if any(word in text for word in ("shop","nearby","location")):
        return "Offline PrintWise help: Open Shops to browse available print shops and compare their location, services, and prices."
    if any(word in text for word in ("order","status","track")):
        return "Offline PrintWise help: Open Orders to review your print jobs and their latest status."
    return "Offline PrintWise help: I can guide you through document previews and edits, downloads, print estimates, nearby shops, and order tracking."

@app.post("/api/assistant/chat")
async def assistant_chat(data:AssistantChatIn,user:User=Depends(current_user)):
    try:
        reply=await asyncio.to_thread(_assistant_reply,user.role,data.messages)
        return {"reply":reply,"fallback":False}
    except HTTPException:
        return {"reply":_offline_assistant_reply(data.messages),"fallback":True}

@app.post("/api/auth/register")
def register(data:RegisterIn, db:Session=Depends(get_db)):
    role=data.role.lower()
    if role not in ("customer","owner"): raise HTTPException(400,"Choose customer or owner")
    if db.query(User).filter_by(email=data.email.lower()).first(): raise HTTPException(409,"Email already registered")
    u=User(name=data.name.strip(),email=data.email.lower(),password_hash=hash_password(data.password),role=role)
    db.add(u); db.flush()
    if role=="owner":
        if not data.shop_name: raise HTTPException(400,"Shop name is required for owner registration")
        db.add(Shop(owner_id=u.id,name=data.shop_name.strip(),address=data.address or "Bengaluru, Karnataka",
                    latitude=data.latitude or 12.9255,longitude=data.longitude or 77.5667))
    db.commit(); db.refresh(u)
    return {"access_token":create_token(u),"token_type":"bearer","user":user_dict(u)}

@app.post("/api/auth/login")
def login(data:LoginIn, db:Session=Depends(get_db)):
    u=db.query(User).filter_by(email=data.email.lower()).first()
    if not u or not verify_password(data.password,u.password_hash): raise HTTPException(401,"Incorrect email or password")
    if u.role != data.role.lower(): raise HTTPException(403,f"This account is registered as {u.role}")
    return {"access_token":create_token(u),"token_type":"bearer","user":user_dict(u)}

@app.post("/api/auth/forgot-password")
def forgot_password(data:ForgotPasswordIn,background_tasks:BackgroundTasks,db:Session=Depends(get_db)):
    if not os.getenv("SMTP_USERNAME","").strip() or not os.getenv("SMTP_APP_PASSWORD","").strip():
        raise HTTPException(503,"Password reset email is not configured. Contact support.")
    user=db.query(User).filter_by(email=data.email.lower()).first()
    if user:
        now=utcnow()
        db.query(PasswordResetToken).filter(
            (PasswordResetToken.expires_at<=now) | (PasswordResetToken.used_at.is_not(None))
        ).delete(synchronize_session=False)
        db.query(PasswordResetToken).filter_by(user_id=user.id).delete(synchronize_session=False)
        token=base64.urlsafe_b64encode(os.urandom(32)).decode("ascii").rstrip("=")
        reset=PasswordResetToken(
            user_id=user.id,
            token_hash=hashlib.sha256(token.encode("utf-8")).hexdigest(),
            expires_at=now+timedelta(minutes=30)
        )
        db.add(reset)
        db.commit()
        reset_url=f"{os.getenv('FRONTEND_ORIGIN','http://localhost:5173').rstrip('/')}/?reset_token={token}"
        background_tasks.add_task(
            send_gmail_notification,
            user.email,
            "Reset your PrintWise password",
            f"Use this link to reset your PrintWise password. The link expires in 30 minutes:\n\n{reset_url}\n\nIf you did not request this, you can ignore this email."
        )
    return {"message":"If an account exists for that email, a password reset link will be sent."}

@app.post("/api/auth/reset-password")
def reset_password(data:ResetPasswordIn,db:Session=Depends(get_db)):
    now=utcnow()
    token_hash=hashlib.sha256(data.token.encode("utf-8")).hexdigest()
    reset=db.query(PasswordResetToken).filter_by(token_hash=token_hash).first()
    if not reset or reset.used_at is not None or reset.expires_at<=now:
        raise HTTPException(400,"This password reset link is invalid or expired. Request a new link.")
    user=db.get(User,reset.user_id)
    if not user:
        raise HTTPException(400,"This password reset link is invalid or expired. Request a new link.")
    user.password_hash=hash_password(data.password)
    db.query(PasswordResetToken).filter_by(user_id=user.id).update(
        {"used_at":now},synchronize_session=False
    )
    db.commit()
    return {"message":"Password updated successfully."}

@app.get("/api/auth/me")
def me(user:User=Depends(current_user),db:Session=Depends(get_db)):
    result=user_dict(user)
    if user.role=="owner":
        shops=db.query(Shop).filter_by(owner_id=user.id).order_by(Shop.id).all()
        result["shops"]=[shop_dict(shop) for shop in shops]
        result["shop"]=result["shops"][0] if result["shops"] else None
    return result

def owned_shop(db,user,shop_id=None):
    query=db.query(Shop).filter_by(owner_id=user.id)
    if shop_id is not None:
        query=query.filter_by(id=shop_id)
    return query.order_by(Shop.id).first()

@app.put("/api/profile")
def update_profile(data:ProfileUpdate,user:User=Depends(current_user),db:Session=Depends(get_db)):
    name=data.name.strip()
    if len(name)<2: raise HTTPException(400,"Name must contain at least two characters")
    user.name=name
    db.commit(); db.refresh(user)
    return user_dict(user)

@app.post("/api/profile/image")
async def upload_profile_image(file:UploadFile=File(...),user:User=Depends(current_user),db:Session=Depends(get_db)):
    filename=await _store_user_image(file)
    old_image=SHOP_IMAGE_DIR/Path(user.image_path).name if user.image_path else None
    user.image_path=filename
    db.commit(); db.refresh(user)
    if old_image and old_image.is_file(): old_image.unlink()
    return user_dict(user)

async def _store_user_image(file:UploadFile):
    suffix,content=await _read_user_image(file)
    filename=f"{uuid.uuid4().hex}{suffix}"
    (SHOP_IMAGE_DIR/filename).write_bytes(content)
    return filename

async def _read_user_image(file:UploadFile):
    suffix=Path(file.filename or "").suffix.lower()
    allowed={".jpg":("image/jpeg",lambda b:b.startswith(b"\xff\xd8\xff")),
             ".jpeg":("image/jpeg",lambda b:b.startswith(b"\xff\xd8\xff")),
             ".png":("image/png",lambda b:b.startswith(b"\x89PNG\r\n\x1a\n")),
             ".webp":("image/webp",lambda b:b.startswith(b"RIFF") and b[8:12]==b"WEBP")}
    if suffix not in allowed: raise HTTPException(400,"Upload a JPG, PNG, or WebP image")
    content=await file.read(5*1024*1024+1)
    content_type,valid_signature=allowed[suffix]
    if len(content)>5*1024*1024: raise HTTPException(413,"Image must be smaller than 5 MB")
    if file.content_type not in (content_type,"application/octet-stream") or not valid_signature(content):
        raise HTTPException(400,"The uploaded file is not a valid image")
    return suffix,content

@app.post("/api/documents/analyse")
async def upload_document(file:UploadFile=File(...),user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    if not file.filename: raise HTTPException(400,"Please choose a file")
    filename=Path(file.filename.replace("\\","/")).name
    content=await file.read()
    if len(content)>20*1024*1024: raise HTTPException(413,"Files must be smaller than 20 MB")
    target=UPLOAD_DIR/f"{uuid.uuid4().hex}_print_ready.pdf"
    try:
        count=convert_document(content,filename,str(target))
    except ValueError as exc:
        target.unlink(missing_ok=True)
        raise HTTPException(400,str(exc)) from exc
    except Exception:
        target.unlink(missing_ok=True)
        raise
    doc=Document(customer_id=user.id,filename=filename,stored_path=str(target),
                 page_count=count,color_pages=0,bw_pages=0,blank_pages=0)
    db.add(doc); db.commit(); db.refresh(doc)
    try:
        result=analyse_pdf(str(target),str(UPLOAD_DIR),doc.id)
    except Exception as e:
        db.delete(doc); db.commit(); target.unlink(missing_ok=True)
        raise HTTPException(422,f"PDF analysis failed: {str(e)}") from e
    doc.color_pages=result["color_pages"]; doc.bw_pages=result["bw_pages"]; doc.blank_pages=result["blank_pages"]
    db.commit()
    result["separated_files"]={
        kind:f"/api/documents/{doc.id}/separated/{kind}"
        for kind in ("color","bw")
        if kind in result["separated_files"]
    }
    result.update({
        "id":doc.id,
        "filename":doc.filename,
        "source_format":Path(filename).suffix.lower().lstrip("."),
        "print_ready_file":f"/api/documents/{doc.id}/print-ready",
    })
    return result

@app.get("/api/documents")
def documents(user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    return [{"id":d.id,"filename":d.filename,"page_count":d.page_count,"color_pages":d.color_pages,
             "bw_pages":d.bw_pages,"blank_pages":d.blank_pages,"created_at":d.created_at.isoformat(),
             "separated_files":{
                 kind:f"/api/documents/{d.id}/separated/{kind}"
                 for kind,pages in (("color",d.color_pages),("bw",d.bw_pages))
                 if pages>0 and (UPLOAD_DIR/f"document_{d.id}_{kind}.pdf").is_file()
             }}
            for d in db.query(Document).filter_by(customer_id=user.id).order_by(Document.created_at.desc()).all()]

@app.get("/api/documents/{document_id}/separated/{kind}")
def separated_document(document_id:int,kind:str,user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    if kind not in ("color","bw"): raise HTTPException(404,"Separated PDF not found")
    document=db.get(Document,document_id)
    if not document or document.customer_id!=user.id: raise HTTPException(404,"Document not found")
    separated=UPLOAD_DIR/f"document_{document.id}_{kind}.pdf"
    if not separated.is_file(): raise HTTPException(404,"Separated PDF is not available")
    stem=re.sub(r"[^A-Za-z0-9._-]+","_",Path(document.filename).stem).strip("._-") or "document"
    filename=f"{stem[:100]}-{kind}.pdf"
    return FileResponse(str(separated),media_type="application/pdf",
                        headers={"Content-Disposition":f'inline; filename="{filename}"'})

@app.get("/api/documents/{document_id}/print-ready")
def print_ready_document(document_id:int,user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    document=db.get(Document,document_id)
    if not document or document.customer_id!=user.id: raise HTTPException(404,"Document not found")
    printable=Path(document.stored_path)
    if not printable.is_file(): raise HTTPException(404,"Print-ready PDF is not available")
    stem=re.sub(r"[^A-Za-z0-9._-]+","_",Path(document.filename).stem).strip("._-") or "document"
    return FileResponse(str(printable),media_type="application/pdf",
                        filename=f"{stem[:100]}-print-ready.pdf")

@app.put("/api/documents/{document_id}/replace")
async def replace_document(document_id:int,file:UploadFile=File(...),user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    document=db.get(Document,document_id)
    if not document or document.customer_id!=user.id:
        raise HTTPException(404,"Document not found")
    if not file.filename:
        raise HTTPException(400,"Please choose a file")
    filename=Path(file.filename.replace("\\","/")).name
    content=await file.read()
    if len(content)>20*1024*1024:
        raise HTTPException(413,"Files must be smaller than 20 MB")

    target=UPLOAD_DIR/f"{uuid.uuid4().hex}_print_ready.pdf"
    temporary=UPLOAD_DIR/f".replace-{uuid.uuid4().hex}"
    temporary.mkdir(parents=True,exist_ok=True)
    try:
        count=convert_document(content,filename,str(target))
        result=analyse_pdf(str(target),str(temporary),document.id)
    except ValueError as exc:
        target.unlink(missing_ok=True)
        shutil.rmtree(temporary,ignore_errors=True)
        raise HTTPException(400,str(exc)) from exc
    except Exception as exc:
        target.unlink(missing_ok=True)
        shutil.rmtree(temporary,ignore_errors=True)
        raise HTTPException(422,f"PDF analysis failed: {str(exc)}") from exc

    old_path=Path(document.stored_path)
    document.filename=filename
    document.stored_path=str(target)
    document.page_count=count
    document.color_pages=result["color_pages"]
    document.bw_pages=result["bw_pages"]
    document.blank_pages=result["blank_pages"]
    db.commit()
    db.refresh(document)

    for kind in ("color","bw"):
        source=temporary/f"document_{document.id}_{kind}.pdf"
        destination=UPLOAD_DIR/f"document_{document.id}_{kind}.pdf"
        if source.is_file():
            source.replace(destination)
        else:
            destination.unlink(missing_ok=True)
    shutil.rmtree(temporary,ignore_errors=True)
    if old_path != target:
        old_path.unlink(missing_ok=True)

    result["separated_files"]={
        kind:f"/api/documents/{document.id}/separated/{kind}"
        for kind in ("color","bw")
        if kind in result["separated_files"]
    }
    result.update({
        "id":document.id,
        "filename":document.filename,
        "source_format":Path(filename).suffix.lower().lstrip("."),
        "print_ready_file":f"/api/documents/{document.id}/print-ready",
    })
    return result

@app.get("/api/shops")
def shops(lat:float=12.9255,lon:float=77.5667,document_id:int|None=None,copies:int=1,duplex:bool=False,
          mode:str="mixed",db:Session=Depends(get_db),user:User=Depends(require_role("customer"))):
    doc=db.get(Document,document_id) if document_id else None
    if doc and doc.customer_id!=user.id: raise HTTPException(404,"Document not found")
    results=[]
    for s in db.query(Shop).filter_by(is_demo=False).all():
        dist=distance_km(lat,lon,s.latitude,s.longitude)
        cost=estimate(doc,s,copies,duplex,mode) if doc else None
        results.append(shop_dict(s,dist,cost))
    return sorted(results,key=lambda x: ((x["estimated_cost"] or 0),x["distance_km"]) if doc else (x["distance_km"]))

@app.post("/api/orders")
def create_order(data:OrderIn,background_tasks:BackgroundTasks,user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    doc=db.get(Document,data.document_id); shop=db.get(Shop,data.shop_id)
    if not doc or doc.customer_id!=user.id: raise HTTPException(404,"Document not found")
    if not shop or shop.is_demo or not shop.is_open: raise HTTPException(404,"Shop is unavailable for PrintWise ordering")
    if data.color_mode not in ("mixed","color","bw"): raise HTTPException(400,"Invalid print mode")
    total=estimate(doc,shop,data.copies,data.duplex,data.color_mode)
    if data.binding.lower()!="none": total+=data.copies*35
    owner=db.get(User,shop.owner_id)
    if not owner: raise HTTPException(404,"Shop owner is unavailable")
    order=Order(order_code="PW-"+uuid.uuid4().hex[:8].upper(),customer_id=user.id,shop_id=shop.id,
        document_id=doc.id,copies=data.copies,duplex=data.duplex,color_mode=data.color_mode,
        paper_size=data.paper_size,binding=data.binding,total_cost=total,notes=data.notes)
    db.add(order); db.flush()
    add_notification(db,owner.id,order.id,"new_order","New customer order",
                     f"{user.name} placed order {order.order_code} for {doc.filename}.")
    add_notification(db,user.id,order.id,"order_placed","Order sent to the shop",
                     f"{order.order_code} is now Pending at {shop.name}.")
    db.commit(); db.refresh(order)
    if owner:
        background_tasks.add_task(send_gmail_notification,owner.email,
            f"New PrintWise order {order.order_code}",
            f"Hello {owner.name},\n\n{user.name} placed order {order.order_code} for {doc.filename} at {shop.name}.\nCurrent status: Pending.\n\nSign in to PrintWise to review the order.")
    return order_dict(order,db)

@app.get("/api/orders")
def list_orders(user:User=Depends(current_user),db:Session=Depends(get_db)):
    q=db.query(Order)
    if user.role=="customer": q=q.filter(Order.customer_id==user.id)
    else:
        q=q.join(Shop,Order.shop_id==Shop.id).filter(Shop.owner_id==user.id)
    return [order_dict(o,db) for o in q.order_by(Order.created_at.desc()).all()]

@app.patch("/api/orders/{order_id}/status")
def update_status(order_id:int,status:str,background_tasks:BackgroundTasks,user:User=Depends(require_role("owner")),db:Session=Depends(get_db)):
    order=db.get(Order,order_id)
    shop=db.get(Shop,order.shop_id) if order else None
    if not order or not shop or shop.owner_id!=user.id: raise HTTPException(404,"Order not found")
    transitions={"Pending":{"Accepted","Rejected"},"Accepted":{"Processing","Rejected"},
                 "Processing":{"Ready","Rejected"},"Ready":{"Completed"},"Completed":set(),"Rejected":set()}
    if status not in transitions: raise HTTPException(400,"Invalid order status")
    if status not in transitions.get(order.status,set()):
        raise HTTPException(409,f"Order cannot move from {order.status} to {status}")
    document=db.get(Document,order.document_id)
    customer=db.get(User,order.customer_id)
    if not customer: raise HTTPException(404,"Customer not found")
    order.status=status
    title={"Accepted":"Order accepted","Processing":"Printing started","Ready":"Print is ready",
           "Completed":"Order completed","Rejected":"Order declined"}[status]
    add_notification(db,customer.id,order.id,f"order_{status.lower()}",title,
                     f"{order.order_code} at {shop.name}: {status}.")
    db.commit(); db.refresh(order)
    if status in ("Ready","Completed","Rejected"):
        background_tasks.add_task(send_gmail_notification,customer.email,
            f"PrintWise order {order.order_code}: {status}",
            f"Hello {customer.name},\n\nYour order {order.order_code} for {document.filename if document else 'your print job'} at {shop.name} is {status}.\n\nSign in to PrintWise to see the latest order details.")
    return order_dict(order,db)

def complete_payment(db,payment,order,gateway_payment_id,background_tasks):
    if payment.status=="paid": return
    shop=db.get(Shop,order.shop_id)
    if not shop: raise HTTPException(404,"Shop not found")
    owner=db.get(User,shop.owner_id) if shop else None
    customer=db.get(User,order.customer_id)
    payment.status="paid"
    payment.gateway_payment_id=gateway_payment_id
    add_notification(db,customer.id,order.id,"payment_received","Payment received",
                     f"Payment for {order.order_code} was received successfully.")
    if owner:
        add_notification(db,owner.id,order.id,"payment_received","Payment received",
                         f"Payment for {order.order_code} ({payment.method}) is complete.")
    db.commit()
    if customer:
        background_tasks.add_task(send_gmail_notification,customer.email,
            f"Payment received for {order.order_code}",
            f"Your payment for PrintWise order {order.order_code} was received successfully.")
    if owner:
        background_tasks.add_task(send_gmail_notification,owner.email,
            f"Payment received for {order.order_code}",
            f"Payment for order {order.order_code} ({payment.method}) from {customer.name if customer else 'the customer'} was received.")

@app.post("/api/orders/{order_id}/payment/razorpay/order")
def create_razorpay_order(order_id:int,data:RazorpayOrderIn,
        user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    order=db.get(Order,order_id)
    if not order or order.customer_id!=user.id: raise HTTPException(404,"Order not found")
    if order.status!="Completed": raise HTTPException(409,"Payment is available only after the owner marks the order Completed")
    amount_paise=round(order.total_cost*100)
    if amount_paise<=0: raise HTTPException(400,"This order has no payable balance")
    payment=db.query(Payment).filter_by(order_id=order.id).first()
    if payment and payment.status=="paid": raise HTTPException(409,"This order is already paid")
    if payment and payment.method=="cod" and payment.status=="cash_due":
        raise HTTPException(409,"Cash on delivery is already selected for this order")
    if payment and payment.status=="initiated" and payment.gateway_order_id:
        if payment.method!=data.method: raise HTTPException(409,"Finish or cancel the current payment method before choosing another")
        key_id,_=razorpay_credentials()
        return {"key_id":key_id,"amount":payment.amount_paise,"currency":"INR",
                "razorpay_order_id":payment.gateway_order_id,"method":payment.method,
                "order_code":order.order_code}
    gateway_order=razorpay_api_request("POST","orders",{
        "amount":amount_paise,"currency":"INR","receipt":order.order_code,
        "notes":{"printwise_order_id":str(order.id)}})
    gateway_order_id=gateway_order.get("id")
    if not isinstance(gateway_order_id,str) or gateway_order.get("amount")!=amount_paise or gateway_order.get("currency")!="INR":
        raise HTTPException(502,"Razorpay returned an order that did not match the PrintWise amount")
    if payment is None:
        payment=Payment(order_id=order.id,method=data.method,status="initiated",
                        amount_paise=amount_paise,gateway_order_id=gateway_order_id)
        db.add(payment)
    else:
        payment.method=data.method
        payment.status="initiated"
        payment.amount_paise=amount_paise
        payment.gateway_order_id=gateway_order_id
        payment.gateway_payment_id=None
    db.commit()
    key_id,_=razorpay_credentials()
    return {"key_id":key_id,"amount":amount_paise,"currency":"INR",
            "razorpay_order_id":gateway_order_id,"method":data.method,
            "order_code":order.order_code}

@app.post("/api/orders/{order_id}/payment/cod")
def choose_cash_on_delivery(order_id:int,background_tasks:BackgroundTasks,
        user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    order=db.get(Order,order_id)
    if not order or order.customer_id!=user.id: raise HTTPException(404,"Order not found")
    if order.status!="Completed": raise HTTPException(409,"Cash on delivery is available only after the order is Completed")
    payment=db.query(Payment).filter_by(order_id=order.id).first()
    if payment and payment.status=="paid": raise HTTPException(409,"This order is already paid")
    if payment and payment.method=="cod" and payment.status=="cash_due":
        return order_dict(order,db)
    if payment and payment.gateway_order_id and payment.status=="initiated":
        raise HTTPException(409,"Finish or cancel the current online payment before choosing cash on delivery")
    shop=db.get(Shop,order.shop_id)
    if not shop: raise HTTPException(404,"Shop not found")
    owner=db.get(User,shop.owner_id)
    if payment is None:
        payment=Payment(order_id=order.id,method="cod",status="cash_due",
                        amount_paise=round(order.total_cost*100))
        db.add(payment)
    elif payment.status!="cash_due":
        payment.method="cod"
        payment.status="cash_due"
        payment.amount_paise=round(order.total_cost*100)
        payment.gateway_order_id=None
        payment.gateway_payment_id=None
    add_notification(db,user.id,order.id,"payment_cod","Cash due at pickup",
                     f"Cash payment of ₹{order.total_cost:.2f} is due to {shop.name} at pickup.")
    if owner:
        add_notification(db,owner.id,order.id,"payment_cod","Cash payment due",
                         f"Order {order.order_code} selected cash on delivery (₹{order.total_cost:.2f}).")
    db.commit()
    if owner:
        background_tasks.add_task(send_gmail_notification,owner.email,
            f"Cash payment due for {order.order_code}",
            f"Order {order.order_code} is complete and the customer selected cash on delivery. Collect ₹{order.total_cost:.2f} at pickup and confirm receipt in PrintWise.")
    return order_dict(order,db)

@app.post("/api/orders/{order_id}/payment/razorpay/verify")
def verify_razorpay_payment(order_id:int,data:RazorpayVerifyIn,
        background_tasks:BackgroundTasks,user:User=Depends(require_role("customer")),db:Session=Depends(get_db)):
    order=db.get(Order,order_id)
    if not order or order.customer_id!=user.id: raise HTTPException(404,"Order not found")
    if order.status!="Completed": raise HTTPException(409,"Payment is available only after the order is Completed")
    payment=db.query(Payment).filter_by(order_id=order.id).first()
    if not payment or payment.method not in ("upi","netbanking"):
        raise HTTPException(409,"There is no active online payment for this order")
    if payment.status=="paid":
        if payment.gateway_payment_id==data.razorpay_payment_id:
            return order_dict(order,db)
        raise HTTPException(409,"This order is already paid with a different payment")
    if payment.status!="initiated":
        raise HTTPException(409,"There is no active online payment for this order")
    if payment.gateway_order_id!=data.razorpay_order_id:
        raise HTTPException(400,"The Razorpay order does not match this PrintWise order")
    _,key_secret=razorpay_credentials()
    signed=f"{payment.gateway_order_id}|{data.razorpay_payment_id}".encode("utf-8")
    expected=hmac.new(key_secret.encode("utf-8"),signed,hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected,data.razorpay_signature):
        raise HTTPException(400,"Razorpay payment signature verification failed")
    gateway_payment=razorpay_api_request("GET",f"payments/{data.razorpay_payment_id}")
    if (gateway_payment.get("order_id")!=payment.gateway_order_id
            or gateway_payment.get("amount")!=payment.amount_paise
            or gateway_payment.get("currency")!="INR"
            or gateway_payment.get("method")!=payment.method):
        raise HTTPException(400,"Razorpay payment details do not match this order")
    if gateway_payment.get("status")=="authorized":
        gateway_payment=razorpay_api_request("POST",f"payments/{data.razorpay_payment_id}/capture",
            {"amount":payment.amount_paise,"currency":"INR"})
    if gateway_payment.get("status")!="captured":
        raise HTTPException(409,"Razorpay has not captured this payment yet")
    complete_payment(db,payment,order,data.razorpay_payment_id,background_tasks)
    return order_dict(order,db)

@app.patch("/api/orders/{order_id}/payment/cash/confirm")
def confirm_cash_payment(order_id:int,background_tasks:BackgroundTasks,
        user:User=Depends(require_role("owner")),db:Session=Depends(get_db)):
    order=db.get(Order,order_id)
    shop=db.get(Shop,order.shop_id) if order else None
    if not order or not shop or shop.owner_id!=user.id: raise HTTPException(404,"Order not found")
    if order.status!="Completed": raise HTTPException(409,"Cash can be confirmed only for a Completed order")
    payment=db.query(Payment).filter_by(order_id=order.id).first()
    if not payment or payment.method!="cod" or payment.status!="cash_due":
        raise HTTPException(409,"There is no cash payment awaiting confirmation")
    complete_payment(db,payment,order,None,background_tasks)
    return order_dict(order,db)

@app.post("/api/payments/razorpay/webhook")
async def razorpay_webhook(request:Request,background_tasks:BackgroundTasks,
        x_razorpay_signature:str=Header(default=""),db:Session=Depends(get_db)):
    webhook_secret=os.getenv("RAZORPAY_WEBHOOK_SECRET","").strip()
    if not webhook_secret: raise HTTPException(503,"Razorpay webhook secret is not configured")
    if not x_razorpay_signature: raise HTTPException(400,"Missing Razorpay webhook signature")
    body=await request.body()
    expected=hmac.new(webhook_secret.encode("utf-8"),body,hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected,x_razorpay_signature):
        raise HTTPException(400,"Razorpay webhook signature verification failed")
    try:
        event=json.loads(body)
    except json.JSONDecodeError as exc:
        raise HTTPException(400,"Invalid Razorpay webhook payload") from exc
    if not isinstance(event,dict):
        raise HTTPException(400,"Invalid Razorpay webhook payload")
    if event.get("event") not in ("payment.captured","order.paid"):
        return {"status":"ignored"}
    payload=event.get("payload")
    payment_payload=payload.get("payment") if isinstance(payload,dict) else None
    payment_entity=payment_payload.get("entity") if isinstance(payment_payload,dict) else None
    if not isinstance(payment_entity,dict):
        raise HTTPException(400,"Invalid Razorpay payment event")
    if payment_entity.get("status")!="captured": return {"status":"ignored"}
    payment=db.query(Payment).filter_by(gateway_order_id=payment_entity.get("order_id")).first()
    if not payment: raise HTTPException(404,"No PrintWise payment matches this Razorpay order")
    order=db.get(Order,payment.order_id)
    if (not order or order.status!="Completed"
            or payment_entity.get("amount")!=payment.amount_paise
            or payment_entity.get("currency")!="INR"):
        raise HTTPException(400,"Razorpay payment does not match the PrintWise order")
    complete_payment(db,payment,order,payment_entity.get("id"),background_tasks)
    return {"status":"processed"}

@app.put("/api/owner/shop")
@app.put("/api/owner/shops/{shop_id}")
def update_shop(data:ShopUpdate,user:User=Depends(require_role("owner")),db:Session=Depends(get_db),
                shop_id:int|None=None):
    shop=owned_shop(db,user,shop_id)
    if not shop: raise HTTPException(404,"Shop profile not found")
    values=data.model_dump()
    for key in ("name","address","phone","services"):
        values[key]=values[key].strip()
    if len(values["name"])<2 or len(values["address"])<3 or not values["services"]:
        raise HTTPException(400,"Shop name, address, and services are required")
    for key,value in values.items(): setattr(shop,key,value)
    db.commit(); db.refresh(shop)
    return shop_dict(shop)

@app.get("/api/owner/shops")
def list_owner_shops(user:User=Depends(require_role("owner")),db:Session=Depends(get_db)):
    shops=db.query(Shop).filter_by(owner_id=user.id).order_by(Shop.id).all()
    return [shop_dict(shop) for shop in shops]

@app.post("/api/owner/shops")
def create_owner_shop(data:ShopUpdate,user:User=Depends(require_role("owner")),db:Session=Depends(get_db)):
    values=data.model_dump()
    for key in ("name","address","phone","services"):
        values[key]=values[key].strip()
    if len(values["name"])<2 or len(values["address"])<3 or not values["services"]:
        raise HTTPException(400,"Shop name, address, and services are required")
    shop=Shop(owner_id=user.id,is_demo=False,**values)
    db.add(shop)
    db.commit()
    db.refresh(shop)
    return shop_dict(shop)

@app.delete("/api/owner/shops/{shop_id}")
def delete_owner_shop(shop_id:int,user:User=Depends(require_role("owner")),db:Session=Depends(get_db)):
    shop=owned_shop(db,user,shop_id)
    if not shop: raise HTTPException(404,"Shop profile not found")
    order_ids=[order_id for (order_id,) in db.query(Order.id).filter_by(shop_id=shop.id).all()]
    image_paths=[image.image_path for image in shop.images]
    if shop.image_path:
        image_paths.append(shop.image_path)
    if order_ids:
        db.query(Notification).filter(Notification.order_id.in_(order_ids)).delete(synchronize_session=False)
        db.query(Payment).filter(Payment.order_id.in_(order_ids)).delete(synchronize_session=False)
        db.query(Order).filter(Order.id.in_(order_ids)).delete(synchronize_session=False)
    db.delete(shop)
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise
    for image_path in image_paths:
        image_file=SHOP_IMAGE_DIR/Path(image_path).name
        if image_file.is_file():
            image_file.unlink()
    return {"id":shop_id,"message":"Shop and associated records deleted.","deleted_orders":len(order_ids)}

@app.post("/api/owner/shop/image")
@app.post("/api/owner/shops/{shop_id}/image")
async def upload_shop_image(file:UploadFile=File(...),user:User=Depends(require_role("owner")),
                            db:Session=Depends(get_db),shop_id:int|None=None):
    shop=owned_shop(db,user,shop_id)
    if not shop: raise HTTPException(404,"Shop profile not found")
    filename=await _store_user_image(file)
    old_image=SHOP_IMAGE_DIR/Path(shop.image_path).name if shop.image_path else None
    shop.image_path=filename
    db.commit(); db.refresh(shop)
    if old_image and old_image.is_file(): old_image.unlink()
    return shop_dict(shop)

@app.post("/api/owner/shop/images")
@app.post("/api/owner/shops/{shop_id}/images")
async def upload_shop_images(files:list[UploadFile]=File(...),user:User=Depends(require_role("owner")),
                             db:Session=Depends(get_db),shop_id:int|None=None):
    shop=owned_shop(db,user,shop_id)
    if not shop: raise HTTPException(404,"Shop profile not found")
    if not files: raise HTTPException(400,"Choose at least one shop photo")
    if len(files)+len(shop.images)+int(bool(shop.image_path))>6:
        raise HTTPException(400,"A shop can have up to 6 photos")
    prepared=[await _read_user_image(file) for file in files]
    filenames=[]
    try:
        for suffix,content in prepared:
            filename=f"{uuid.uuid4().hex}{suffix}"
            (SHOP_IMAGE_DIR/filename).write_bytes(content)
            filenames.append(filename)
            db.add(ShopImage(shop_id=shop.id,image_path=filename))
        db.commit()
    except (OSError,SQLAlchemyError):
        db.rollback()
        for filename in filenames:
            image_file=SHOP_IMAGE_DIR/filename
            if image_file.is_file(): image_file.unlink()
        raise
    db.refresh(shop)
    return shop_dict(shop)

@app.delete("/api/owner/shop/images/{image_id}")
@app.delete("/api/owner/shops/{shop_id}/images/{image_id}")
def delete_shop_image(image_id:str,user:User=Depends(require_role("owner")),db:Session=Depends(get_db),
                      shop_id:int|None=None):
    shop=owned_shop(db,user,shop_id)
    if not shop: raise HTTPException(404,"Shop profile not found")
    if image_id=="legacy":
        if not shop.image_path: raise HTTPException(404,"Shop photo not found")
        filename=shop.image_path
        shop.image_path=None
    else:
        if not image_id.isdigit(): raise HTTPException(404,"Shop photo not found")
        image=db.query(ShopImage).filter_by(id=int(image_id),shop_id=shop.id).first()
        if not image: raise HTTPException(404,"Shop photo not found")
        filename=image.image_path
        db.delete(image)
    db.commit()
    image_file=SHOP_IMAGE_DIR/Path(filename).name
    if image_file.is_file(): image_file.unlink()
    db.refresh(shop)
    return shop_dict(shop)

@app.get("/api/owner/summary")
def owner_summary(user:User=Depends(require_role("owner")),db:Session=Depends(get_db)):
    orders=(db.query(Order).join(Shop,Order.shop_id==Shop.id)
            .filter(Shop.owner_id==user.id).all())
    return {"total":len(orders),"pending":sum(o.status=="Pending" for o in orders),
            "processing":sum(o.status in ("Accepted","Processing") for o in orders),
            "completed":sum(o.status=="Completed" for o in orders),
            "revenue":round(sum(o.total_cost for o in orders if o.status=="Completed"),2)}
