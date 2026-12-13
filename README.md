# PrintWise AI

A full-stack smart printing marketplace based on the supplied Project Review-1 presentation.

## Stack
- Frontend: React + Vite + JavaScript + CSS
- Backend: Python + FastAPI + SQLAlchemy
- Database: SQLite
- Print-ready document conversion and PDF analysis: PyMuPDF, Pillow, and Office document readers
- Authentication: JWT + bcrypt password hashing

## Features
- Role selection at entry: Customer or Shop Owner
- Separate registration/login flows and role-protected dashboards
- Upload PDF, image, text/data, Word, Excel, or PowerPoint files up to 100 pages; convert to a print-ready PDF, classify pages, and download protected print-ready or colour/B&W PDFs
- Customer cost calculator with estimates and potential savings comparison
- Nearby shop ranking using distance, estimated price and service match
- Customer shop directory with in-page maps, search, area filters and owner-uploaded shop photos
- Owner-only management of multiple shop listings and photos, including deletion of a shop and its associated orders, payments, and notifications, with shop-specific settings and a combined order queue
- Profile name/photo settings, persistent light/dark mode, in-app order/payment notifications and horizontal quick navigation for both roles
- Separate customer and shop-owner PrintWise assistants
- Customer order placement, invoice view, lifecycle tracking and live status refresh
- Owner order queue, accept/reject, processing, ready and completed status updates
- Post-completion payment by Razorpay test-mode UPI/net banking or cash on delivery
- Optional Gmail email alerts for new orders, ready/completed/rejected jobs and payment events
- Shop profile, pricing and service management

## Requirements
- Python 3.10+
- Node.js 18+

## Run on Windows (PowerShell)

### 1. Backend
```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```
Backend: http://127.0.0.1:8000
API docs: http://127.0.0.1:8000/docs

### AI assistant configuration
Set `AI_API_KEY` or `OPENAI_API_KEY` in `backend/.env` to the key for your OpenAI-compatible provider. The backend accepts either key name. Optionally set `AI_BASE_URL` (the provider API base URL) and `AI_MODEL`; defaults target OpenAI's API and `gpt-4o-mini`. Restart the backend after changing `.env`. If the provider returns HTTP 401, verify the key is active and belongs to the provider configured in `AI_BASE_URL`. If it returns HTTP 429, check provider billing, available credits, project spending limits, and API rate limits. Customer and owner chats use different PrintWise guidance. Chat text and the signed-in role are sent to the configured provider; uploaded PDFs, account records, and shop/order records are not included in the assistant request. Review the provider's data-retention terms before use.

If the provider is unavailable or not configured, the chatbot displays a local PrintWise help response instead of a raw provider error.

### Email and payment configuration
In-app notifications work without external credentials. To enable Gmail alerts, set `SMTP_USERNAME` to the sending Gmail address and `SMTP_APP_PASSWORD` to a Google App Password in `backend/.env` (remove spaces from the 16-character value). Use an App Password, not your Gmail account password; keep it private and do not commit `.env`. SMTP defaults to Gmail on port 587 with STARTTLS. Set `SMTP_FROM` only if the sender address should differ.

To try online payments, configure `RAZORPAY_KEY_ID` with a Razorpay **test** key beginning with `rzp_test_` and set `RAZORPAY_KEY_SECRET` in `backend/.env`. Payment options appear only after an order is marked Completed. UPI and net-banking checkout use Razorpay test mode; cash on delivery is confirmed by the owning shop after collection. Set `RAZORPAY_WEBHOOK_SECRET` only when configuring a Razorpay webhook endpoint at `/api/payments/razorpay/webhook`. Never use live keys with this test-only integration.

### 2. Frontend (new terminal)
```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```
Frontend: http://localhost:5173

## First-run workflow
1. Open the frontend and choose Customer or Shop Owner.
2. Register a shop owner and add the first shop’s details, prices and services. Add more locations later from **Shop & profile** in the owner dashboard.
3. Sign out and register a customer account.
4. Upload a PDF, image, text/data file, or Office document and wait for conversion and analysis.
5. Choose copies, colour mode, duplex preference and a registered shop; place an order.
6. The owner dashboard shows incoming orders; accept and update their status.
7. Customer and owner dashboards poll for order updates and in-app notifications while open.
8. The customer selects UPI, net banking or cash after the owner marks the order Completed. The owner confirms cash receipt in the order queue.

## Location and shops
Shop discovery includes PrintWise shops registered by their owners. One owner account can manage multiple shop listings; each listing has its own address, map coordinates, contact number, per-page prices, duplex discount, services, open status and photos. No sample shops or community-directory listings are preloaded; owner-created shops appear in customer search and can accept orders. The directory lets customers choose an area or request their current location; location access is optional. Shop photos are owner-provided, with clearly labelled category reference images shown until a shop uploads its own.

Profile images and shop photos are stored in the dedicated `uploads/shop-images` folder. Separated PDFs are served through authenticated customer-only endpoints rather than a public uploads directory.

## Document conversion and PDF analysis notes
PrintWise accepts PDF, JPG/JPEG, PNG, WebP, BMP, GIF, TIFF, TXT, Markdown, LOG, CSV, TSV, JSON, XML, YAML, DOCX, XLSX, and PPTX files up to 20 MB. Images become A4 PDF pages; text and structured data are laid out as readable pages; Office documents are converted from their text and tables. This is a print-friendly content conversion, not a pixel-identical Microsoft Office renderer. Password-protected PDFs and unsupported or malformed files are rejected with an error.

The analyser renders each page and uses pixel statistics to classify it as blank, colour or black-and-white. This is a practical baseline, not a certified print RIP or a trained Random Forest model. Embedded images, scanned pages, coloured annotations and unusual PDFs can affect classification. Always allow the customer to review the result before ordering.


## Production checklist
- Set a long random `SECRET_KEY` in backend `.env`.
- Use HTTPS and a production database.
- Configure CORS to your deployed frontend domain only.
- Add malware scanning, file size limits, retention/deletion policy and private object storage.
- Integrate a maps/geocoding provider for accurate shop discovery.
- Complete Razorpay merchant onboarding, verify webhook delivery, and complete payment compliance review before any production payment integration.
- Configure and verify SMTP delivery; use a durable background job service if email volume grows.
