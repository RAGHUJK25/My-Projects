import csv
import io
import itertools
import json
import textwrap
from pathlib import Path

import fitz
from docx import Document as WordDocument
from openpyxl import load_workbook
from PIL import Image, ImageOps
from pptx import Presentation


SUPPORTED_EXTENSIONS = {
    ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif", ".tif", ".tiff",
    ".txt", ".md", ".log", ".csv", ".tsv", ".json", ".xml", ".yaml", ".yml",
    ".docx", ".xlsx", ".pptx",
}
MAX_PAGES = 100
PAGE_WIDTH = 595.28
PAGE_HEIGHT = 841.89
FONT_CANDIDATES = (
    Path("C:/Windows/Fonts/Nirmala.ttc"),
    Path("/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf"),
    Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    Path("/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf"),
)


def _text_content(content: bytes, suffix: str) -> str:
    if suffix == ".docx":
        try:
            document = WordDocument(io.BytesIO(content))
            sections = [paragraph.text for paragraph in document.paragraphs if paragraph.text.strip()]
            for table in document.tables:
                sections.extend("  |  ".join(cell.text.strip() for cell in row.cells) for row in table.rows)
            return "\n".join(sections)
        except Exception as exc:
            raise ValueError("Unable to read this Word document") from exc
    if suffix == ".xlsx":
        try:
            workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
            sections = []
            for sheet in workbook.worksheets:
                sections.append(f"[{sheet.title}]")
                sections.extend(
                    "  |  ".join("" if value is None else str(value) for value in row)
                    for row in sheet.iter_rows(values_only=True)
                )
            workbook.close()
            return "\n".join(sections)
        except Exception as exc:
            raise ValueError("Unable to read this Excel workbook") from exc
    if suffix == ".pptx":
        try:
            presentation = Presentation(io.BytesIO(content))
            sections = []
            for slide_number, slide in enumerate(presentation.slides, start=1):
                sections.append(f"[Slide {slide_number}]")
                sections.extend(shape.text for shape in slide.shapes if getattr(shape, "has_text_frame", False) and shape.text.strip())
                for shape in slide.shapes:
                    if getattr(shape, "has_table", False):
                        sections.extend(
                            "  |  ".join(cell.text.strip() for cell in row.cells)
                            for row in shape.table.rows
                        )
            return "\n".join(sections)
        except Exception as exc:
            raise ValueError("Unable to read this PowerPoint presentation") from exc

    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content.decode("utf-16")
        except UnicodeDecodeError as exc:
            raise ValueError("This text file must use UTF-8 or UTF-16 encoding") from exc

    if suffix == ".json":
        try:
            text = json.dumps(json.loads(text), ensure_ascii=False, indent=2)
        except json.JSONDecodeError as exc:
            raise ValueError("This JSON file is not valid") from exc
    elif suffix in {".csv", ".tsv"}:
        delimiter = "\t" if suffix == ".tsv" else ","
        try:
            rows = list(csv.reader(io.StringIO(text), delimiter=delimiter, strict=True))
        except csv.Error as exc:
            raise ValueError("This table file could not be read") from exc
        text = "\n".join("  |  ".join(cell.strip() for cell in row) for row in rows)

    return text


def _text_lines(text: str) -> list[str]:
    lines = []
    for source_line in text.expandtabs(4).splitlines() or [""]:
        wrapped = textwrap.wrap(
            source_line,
            width=100,
            break_long_words=True,
            break_on_hyphens=False,
            replace_whitespace=False,
            drop_whitespace=True,
        )
        lines.extend(wrapped or [""])
    return lines


def _text_font(text: str, filename: str) -> tuple[str, str | None]:
    font_file = next((path for path in FONT_CANDIDATES if path.is_file()), None)
    font = fitz.Font(fontfile=str(font_file)) if font_file else fitz.Font("helv")
    missing = {
        character
        for character in itertools.chain(filename, text)
        if not character.isspace()
        and ord(character) >= 32
        and not font.has_glyph(ord(character))
    }
    if missing:
        raise ValueError("This file contains characters not supported by the available print fonts")
    return ("printwise", str(font_file)) if font_file else ("helv", None)


def _text_to_pdf(text: str, filename: str, target: Path) -> int:
    lines = _text_lines(text)
    font_name, font_file = _text_font(text, filename)
    pdf = fitz.open()
    line_height = 12
    top = 88
    bottom = PAGE_HEIGHT - 48
    page = None
    y = bottom
    try:
        for line in lines:
            if page is None or y + line_height > bottom:
                if len(pdf) >= MAX_PAGES:
                    raise ValueError(f"This file is too long to format (maximum {MAX_PAGES} pages)")
                page = pdf.new_page(width=PAGE_WIDTH, height=PAGE_HEIGHT)
                page.insert_text((48, 48), filename[:90], fontname=font_name, fontfile=font_file, fontsize=12)
                page.draw_line((48, 62), (PAGE_WIDTH - 48, 62), color=(0.78, 0.83, 0.79))
                y = top
            page.insert_text((48, y), line, fontname=font_name, fontfile=font_file, fontsize=9)
            y += line_height

        pdf.save(str(target))
        return len(pdf)
    finally:
        pdf.close()


def _image_to_pdf(content: bytes, target: Path) -> int:
    output = fitz.open()
    try:
        with Image.open(io.BytesIO(content)) as image:
            frame_count = getattr(image, "n_frames", 1)
            if frame_count > MAX_PAGES:
                raise ValueError(f"This image contains too many pages (maximum {MAX_PAGES})")
            for frame_number in range(frame_count):
                image.seek(frame_number)
                if image.width * image.height > 50_000_000:
                    raise ValueError("This image is too large to format safely")
                frame = ImageOps.exif_transpose(image.copy()).convert("RGBA")
                background = Image.new("RGB", frame.size, "white")
                background.paste(frame, mask=frame.getchannel("A"))
                image_stream = io.BytesIO()
                background.save(image_stream, format="PNG")
                page = output.new_page(width=PAGE_WIDTH, height=PAGE_HEIGHT)
                page.insert_image(
                    fitz.Rect(36, 36, PAGE_WIDTH - 36, PAGE_HEIGHT - 36),
                    stream=image_stream.getvalue(),
                    keep_proportion=True,
                )
        output.save(str(target))
        return len(output)
    finally:
        output.close()


def convert_document(content: bytes, filename: str, target_path: str) -> int:
    """Convert supported user files to a normalized PDF and return its page count."""
    suffix = Path(filename).suffix.lower()
    if suffix not in SUPPORTED_EXTENSIONS:
        supported = ", ".join(sorted(SUPPORTED_EXTENSIONS))
        raise ValueError(f"Unsupported file type. Please use one of: {supported}")
    if not content:
        raise ValueError("The uploaded file is empty")

    target = Path(target_path)
    if suffix == ".pdf":
        try:
            source = fitz.open(stream=content, filetype="pdf")
            if source.is_encrypted or not len(source):
                source.close()
                raise ValueError("This PDF is empty or password-protected")
            if len(source) > MAX_PAGES:
                source.close()
                raise ValueError(f"This PDF has too many pages (maximum {MAX_PAGES} pages)")
            source.save(str(target))
            count = len(source)
            source.close()
            return count
        except (fitz.FileDataError, RuntimeError) as exc:
            raise ValueError("Unable to read this PDF. Check that it is not damaged or password-protected") from exc

    if suffix in {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif", ".tif", ".tiff"}:
        try:
            return _image_to_pdf(content, target)
        except (OSError, ValueError, Image.DecompressionBombError) as exc:
            if isinstance(exc, ValueError) and str(exc).startswith("This image"):
                raise
            raise ValueError("Unable to read this image file") from exc

    text = _text_content(content, suffix)
    return _text_to_pdf(text, Path(filename).name, target)
