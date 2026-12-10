from shops import router as shop_router
# ============================================================
# PRINTWISE AI
# PDF ANALYSIS + PDF SEGREGATION SERVICE
# ============================================================

from fastapi import FastAPI, UploadFile, File, HTTPException, Request  # pyright: ignore[reportMissingImports]
from fastapi.middleware.cors import CORSMiddleware  # pyright: ignore[reportMissingImports]
from fastapi.staticfiles import StaticFiles  # pyright: ignore[reportMissingImports]

import os
import uuid

from analyzer import analyze_pdf, create_separated_pdfs
from database import create_tables


# ============================================================
# APPLICATION
# ============================================================

app = FastAPI(
    title="PrintWise AI",
    description="AI powered PDF printing analysis service",
    version="1.0"
)
create_tables()

app.include_router(
    shop_router
)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# FOLDERS
# ============================================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_DIR = os.path.join(BASE_DIR, "outputs")
FRONTEND_DIR = os.path.join(os.path.dirname(BASE_DIR), "frontend")

os.makedirs(OUTPUT_DIR, exist_ok=True)


# ============================================================
# SERVE GENERATED PDF FILES
# ============================================================

app.mount("/outputs", StaticFiles(directory=OUTPUT_DIR), name="outputs")


# ============================================================
# ANALYZE PDF ENDPOINT
# ============================================================

@app.post("/analyze")
async def analyze_pdf_endpoint(request: Request, file: UploadFile = File(...)):
    # Validate file
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file selected.")

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted.")

    pdf_data = await file.read()

    if not pdf_data:
        raise HTTPException(status_code=400, detail="The uploaded PDF is empty.")

    # Save uploaded PDF to temp file for analyzer
    analysis_id = uuid.uuid4().hex
    analysis_folder = os.path.join(OUTPUT_DIR, analysis_id)
    os.makedirs(analysis_folder, exist_ok=True)

    temp_pdf_path = os.path.join(analysis_folder, "uploaded.pdf")
    with open(temp_pdf_path, "wb") as f:
        f.write(pdf_data)

    try:
        # Analyze PDF using analyzer module
        result = analyze_pdf(temp_pdf_path)

        # Create separated PDFs
        pdf_paths = create_separated_pdfs(temp_pdf_path, analysis_folder, result)

        # Build download URLs - use request base URL
        base_url = (
            os.getenv("BASE_URL")
            or str(request.base_url).rstrip("/")
        )

        output_files = {}
        for key, path in pdf_paths.items():
            if path and os.path.exists(path):
                filename = os.path.basename(path)
                output_files[key] = f"{base_url}/outputs/{analysis_id}/{filename}"
            else:
                output_files[key] = None

        # Format page results for frontend
        page_results = []
        for i in range(result["total_pages"]):
            page_num = i + 1
            if page_num in result["blank_pages"]:
                label = "BLANK"
            elif page_num in result["color_pages"]:
                label = "COLOR"
            else:
                label = "B&W"

            page_results.append({
                "page": page_num,
                "label": label,
                "blank_ratio": 0.0 if label == "BLANK" else 0.001,
                "color_ratio": 0.02 if label == "COLOR" else 0.0
            })

        return {
            "success": True,
            "filename": file.filename,
            "total_pages": result["total_pages"],
            "black_white_count": result["black_white_count"],
            "color_count": result["color_count"],
            "blank_count": result["blank_count"],
            "black_white_pages": result["black_white_pages"],
            "color_pages": result["color_pages"],
            "blank_pages": result["blank_pages"],
            "pages": page_results,
            "output_files": output_files
        }

    finally:
        # Clean up temp PDF
        if os.path.exists(temp_pdf_path):
            os.remove(temp_pdf_path)


# ============================================================
# SERVE FRONTEND STATIC FILES (must be last)
# ============================================================

app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")