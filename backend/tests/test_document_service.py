import io
import tempfile
import unittest
from pathlib import Path

import fitz
from docx import Document as WordDocument
from openpyxl import Workbook
from PIL import Image
from pptx import Presentation
from pptx.util import Inches

from app.document_service import convert_document
from app.pdf_service import analyse_pdf


class DocumentConversionTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.target = Path(self.temp_dir.name) / "print-ready.pdf"

    def tearDown(self):
        self.temp_dir.cleanup()

    def convert_and_read(self, content, filename):
        page_count = convert_document(content, filename, str(self.target))
        with fitz.open(self.target) as pdf:
            text = "\n".join(page.get_text() for page in pdf).replace("\u00a0", " ")
        return page_count, text

    def test_formats_csv_as_readable_pdf(self):
        page_count, text = self.convert_and_read(b"Name,Pages\nReport,12\n", "summary.csv")

        self.assertEqual(page_count, 1)
        self.assertIn("Name  |  Pages", text)
        self.assertIn("Report  |  12", text)
        analysis = analyse_pdf(str(self.target), self.temp_dir.name, 1)
        self.assertEqual(analysis["page_count"], 1)

    def test_converts_image_to_single_a4_pdf_page(self):
        source = io.BytesIO()
        Image.new("RGB", (200, 100), "white").save(source, format="PNG")

        page_count, _ = self.convert_and_read(source.getvalue(), "photo.png")

        self.assertEqual(page_count, 1)
        with fitz.open(self.target) as pdf:
            self.assertAlmostEqual(pdf[0].rect.width, 595.28, places=1)
            self.assertAlmostEqual(pdf[0].rect.height, 841.89, places=1)

    def test_converts_word_paragraphs_to_pdf(self):
        source = WordDocument()
        source.add_paragraph("Ready to print")
        stream = io.BytesIO()
        source.save(stream)

        page_count, text = self.convert_and_read(stream.getvalue(), "notes.docx")

        self.assertEqual(page_count, 1)
        self.assertIn("Ready to print", text)

    def test_converts_spreadsheet_cells_to_pdf(self):
        source = Workbook()
        source.active.title = "Orders"
        source.active.append(["Item", "Copies"])
        source.active.append(["Flyer", 20])
        stream = io.BytesIO()
        source.save(stream)

        page_count, text = self.convert_and_read(stream.getvalue(), "orders.xlsx")

        self.assertEqual(page_count, 1)
        self.assertIn("[Orders]", text)
        self.assertIn("Flyer  |  20", text)

    def test_converts_presentation_slide_text_to_pdf(self):
        source = Presentation()
        slide = source.slides.add_slide(source.slide_layouts[6])
        textbox = slide.shapes.add_textbox(Inches(1), Inches(1), Inches(4), Inches(1))
        textbox.text = "Quarterly results"
        stream = io.BytesIO()
        source.save(stream)

        page_count, text = self.convert_and_read(stream.getvalue(), "results.pptx")

        self.assertEqual(page_count, 1)
        self.assertIn("Quarterly results", text)

    def test_preserves_pdf_page_count(self):
        source = fitz.open()
        source.new_page()
        source.new_page()
        stream = source.tobytes()
        source.close()

        page_count, _ = self.convert_and_read(stream, "existing.pdf")

        self.assertEqual(page_count, 2)

    def test_accepts_up_to_100_pdf_pages_and_rejects_more(self):
        source = fitz.open()
        for _ in range(100):
            source.new_page()
        hundred_page_pdf = source.tobytes()
        source.new_page()
        hundred_one_page_pdf = source.tobytes()
        source.close()

        self.assertEqual(convert_document(hundred_page_pdf, "hundred.pdf", str(self.target)), 100)
        with self.assertRaisesRegex(ValueError, "maximum 100 pages"):
            convert_document(hundred_one_page_pdf, "too-many.pdf", str(self.target))

    def test_rejects_unsupported_extensions(self):
        with self.assertRaisesRegex(ValueError, "Unsupported file type"):
            convert_document(b"data", "archive.zip", str(self.target))


if __name__ == "__main__":
    unittest.main()
