import fitz
from pathlib import Path

def analyse_pdf(path: str, output_dir: str, doc_id: int):
    pdf = fitz.open(path)
    groups = {"color": [], "bw": [], "blank": []}
    details = []
    for index, page in enumerate(pdf):
        pix = page.get_pixmap(matrix=fitz.Matrix(0.65, 0.65), colorspace=fitz.csRGB, alpha=False)
        samples = pix.samples
        total = pix.width * pix.height
        nonwhite = 0
        chromatic = 0
        # Sample every fourth pixel to keep analysis fast on large documents.
        for p in range(0, len(samples) - 2, 12):
            r, g, b = samples[p], samples[p+1], samples[p+2]
            if min(r, g, b) < 242:
                nonwhite += 1
                if max(r, g, b) - min(r, g, b) > 22 and max(r, g, b) < 250:
                    chromatic += 1
        sampled = max(1, (len(samples) // 3 + 3) // 4)
        ink_ratio = nonwhite / sampled
        color_ratio = chromatic / max(1, nonwhite)
        if ink_ratio < 0.0018:
            kind = "blank"
        elif color_ratio > 0.025:
            kind = "color"
        else:
            kind = "bw"
        groups[kind].append(index)
        details.append({"page": index + 1, "type": kind, "ink_ratio": round(ink_ratio, 4)})
    outputs = {}
    for kind, indexes in groups.items():
        if indexes:
            out = fitz.open()
            for i in indexes:
                out.insert_pdf(pdf, from_page=i, to_page=i)
            target = str(Path(output_dir) / f"document_{doc_id}_{kind}.pdf")
            out.save(target)
            out.close()
            outputs[kind] = f"/files/{Path(target).name}"
    page_text = " ".join(p.get_text() for p in pdf)
    result = {
        "page_count": len(pdf),
        "color_pages": len(groups["color"]),
        "bw_pages": len(groups["bw"]),
        "blank_pages": len(groups["blank"]),
        "details": details,
        "separated_files": outputs,
        "text_preview": " ".join(page_text.split())[:500]
    }
    pdf.close()
    return result
