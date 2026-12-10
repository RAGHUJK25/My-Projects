import os
import pymupdf as fitz
import cv2
import numpy as np
def analyze_page(page):
    """
    Analyze one PDF page.

    Returns:
        page_type: BLANK, B&W, or COLOR
    """

    # Render the PDF page as an image.
    pixmap = page.get_pixmap(
        matrix=fitz.Matrix(1.5, 1.5),
        alpha=False
    )

    # Convert PDF image data into a NumPy array.
    image = np.frombuffer(
        pixmap.samples,
        dtype=np.uint8
    )

    # Determine image dimensions.
    image = image.reshape(
        pixmap.height,
        pixmap.width,
        pixmap.n
    )

    # OpenCV expects BGR for a 3-channel image.
    if pixmap.n == 3:

        bgr_image = image

    else:

        bgr_image = cv2.cvtColor(
            image,
            cv2.COLOR_RGB2BGR
        )

    # Convert image to grayscale.
    gray = cv2.cvtColor(
        bgr_image,
        cv2.COLOR_BGR2GRAY
    )

    # ----------------------------------------
    # BLANK PAGE DETECTION
    # ----------------------------------------

    # Convert to grayscale
    gray = cv2.cvtColor(bgr_image, cv2.COLOR_BGR2GRAY)

    # Small noise removal
    gray = cv2.GaussianBlur(gray, (3, 3), 0)

    # Anything darker than 245 is considered meaningful content.
    content_pixels = np.count_nonzero(gray < 245)
    total_pixels = gray.size

    if total_pixels == 0:
        blank_ratio = 0.0
    else:
        blank_ratio = content_pixels / total_pixels

    # Very little content = blank (less than 0.2% content)
    if blank_ratio < 0.002:
        return "BLANK"


    # ----------------------------------------
    # COLOR DETECTION
    # ----------------------------------------

    # Calculate the difference between
    # color channels.

    b, g, r = cv2.split(bgr_image)

    color_difference = (
        np.abs(
            r.astype(np.int16) -
            g.astype(np.int16)
        )
        +
        np.abs(
            g.astype(np.int16) -
            b.astype(np.int16)
        )
        +
        np.abs(
            r.astype(np.int16) -
            b.astype(np.int16)
        )
    )

    colorful_pixels = np.sum(
        color_difference > 30
    )

    colorful_ratio = (
        colorful_pixels /
        total_pixels
    )


    # If enough pixels have meaningful
    # color differences, classify as COLOR.

    if colorful_ratio >= 0.02:

        return "COLOR"


    # Otherwise classify as B&W.

    return "B&W"


def analyze_pdf(pdf_path):

    """
    Analyze every page in a PDF.

    Returns a dictionary containing
    page classifications.
    """

    document = fitz.open(pdf_path)


    total_pages = len(document)

    black_white_pages = []

    color_pages = []

    blank_pages = []


    for index, page in enumerate(document):

        page_number = index + 1

        page_type = analyze_page(page)


        if page_type == "B&W":

            black_white_pages.append(
                page_number
            )


        elif page_type == "COLOR":

            color_pages.append(
                page_number
            )


        elif page_type == "BLANK":

            blank_pages.append(
                page_number
            )


    document.close()


    return {

        "total_pages": total_pages,

        "black_white_pages":
            black_white_pages,

        "color_pages":
            color_pages,

        "blank_pages":
            blank_pages,

        "black_white_count":
            len(black_white_pages),

        "color_count":
            len(color_pages),

        "blank_count":
            len(blank_pages)

    }


def create_separated_pdfs(
    pdf_path,
    output_directory,
    analysis_result
):

    # Open original PDF

    document = fitz.open(pdf_path)


    # Create output directory

    os.makedirs(
        output_directory,
        exist_ok=True
    )


    # Output paths

    bw_path = os.path.join(
        output_directory,
        "black-white-pages.pdf"
    )


    color_path = os.path.join(
        output_directory,
        "color-pages.pdf"
    )


    printable_path = os.path.join(
        output_directory,
        "printable-pages.pdf"
    )


    # Create new PDF documents

    bw_document = fitz.open()

    color_document = fitz.open()

    printable_document = fitz.open()


    # Page lists

    bw_pages = analysis_result[
        "black_white_pages"
    ]

    color_pages = analysis_result[
        "color_pages"
    ]


    # Add B&W pages

    for page_number in bw_pages:

        page_index = page_number - 1

        bw_document.insert_pdf(
            document,
            from_page=page_index,
            to_page=page_index
        )

        printable_document.insert_pdf(
            document,
            from_page=page_index,
            to_page=page_index
        )


    # Add Color pages

    for page_number in color_pages:

        page_index = page_number - 1

        color_document.insert_pdf(
            document,
            from_page=page_index,
            to_page=page_index
        )

        printable_document.insert_pdf(
            document,
            from_page=page_index,
            to_page=page_index
        )


    # Save B&W PDF

    if len(bw_document) > 0:

        bw_document.save(
            bw_path
        )

    else:

        bw_path = None


    # Save Color PDF

    if len(color_document) > 0:

        color_document.save(
            color_path
        )

    else:

        color_path = None


    # Save Printable PDF

    if len(printable_document) > 0:

        printable_document.save(
            printable_path
        )

    else:

        printable_path = None


    # Close documents

    bw_document.close()

    color_document.close()

    printable_document.close()

    document.close()


    return {

        "black_white_pdf":
            bw_path,

        "color_pdf":
            color_path,

        "printable_pdf":
            printable_path

    }