// ============================================================
// PRINTWISE AI - PDF ANALYSIS FRONTEND
// ============================================================

document.addEventListener("DOMContentLoaded", () => {

    // ========================================================
    // API
    // ========================================================

    const API_URL = window.location.origin;


    // ========================================================
    // GET HTML ELEMENTS
    // ========================================================

    const pdfInput =
        document.getElementById("pdfInput");

    const uploadBox =
        document.getElementById("uploadBox");

    const filePreview =
        document.getElementById("filePreview");

    const fileName =
        document.getElementById("fileName");

    const fileSize =
        document.getElementById("fileSize");

    const removeFile =
        document.getElementById("removeFile");

    const analyzeButton =
        document.getElementById("analyzeButton");

    const uploadMessage =
        document.getElementById("uploadMessage");

    const resultSection =
        document.getElementById("resultSection");

    const downloadBW =
        document.getElementById("downloadBW");

    const downloadColor =
        document.getElementById("downloadColor");

    const downloadPrintable =
        document.getElementById("downloadPrintable");
    const calculateCost =
    document.getElementById("calculateCost");

    const bwPrice =
    document.getElementById("bwPrice");

    const colorPrice =
    document.getElementById("colorPrice");

    const duplexPrice =
    document.getElementById("duplexPrice");

    const costResult =
    document.getElementById("costResult");

    const bwCost =
    document.getElementById("bwCost");

    const colorCost =
    document.getElementById("colorCost");

    const normalCost =
    document.getElementById("normalCost");

    const duplexCost =
    document.getElementById("duplexCost");

    const estimatedSaving =
    document.getElementById("estimatedSaving");

    const recommendationText =
    document.getElementById(
        "recommendationText"
    );

// ========================================================
// PRINT COST CALCULATOR
// ========================================================

calculateCost.addEventListener(
    "click",
    calculatePrintingCost
);


function calculatePrintingCost() {

    // ----------------------------------------------------
    // Make sure PDF has been analyzed
    // ----------------------------------------------------

    if (!selectedFile) {

        showMessage(
            "Please upload and analyze a PDF first.",
            "error"
        );

        return;
    }


    // ----------------------------------------------------
    // Get analyzed page counts
    // ----------------------------------------------------

    const total =
        parseInt(
            document.getElementById(
                "totalPages"
            ).textContent
        ) || 0;


    const bwPages =
        parseInt(
            document.getElementById(
                "bwPages"
            ).textContent
        ) || 0;


    const colorPages =
        parseInt(
            document.getElementById(
                "colorPages"
            ).textContent
        ) || 0;


    const blankPages =
        parseInt(
            document.getElementById(
                "blankPages"
            ).textContent
        ) || 0;


    // ----------------------------------------------------
    // Get prices
    // ----------------------------------------------------

    const bwRate =
        parseFloat(
            bwPrice.value
        ) || 0;


    const colorRate =
        parseFloat(
            colorPrice.value
        ) || 0;


    const duplexRate =
        parseFloat(
            duplexPrice.value
        ) || 0;


    // ----------------------------------------------------
    // Calculate normal printing cost
    // ----------------------------------------------------

    const calculatedBWCost =
        bwPages * bwRate;


    const calculatedColorCost =
        colorPages * colorRate;


    const calculatedNormalCost =
        calculatedBWCost +
        calculatedColorCost;


    // ----------------------------------------------------
    // Duplex estimate
    // ----------------------------------------------------

    const printablePages =
        bwPages +
        colorPages;


    const sheetsRequired =
        Math.ceil(
            printablePages / 2
        );


    const calculatedDuplexCost =
        sheetsRequired *
        duplexRate;


    // ----------------------------------------------------
    // Calculate saving
    // ----------------------------------------------------

    const saving =
        Math.max(
            0,
            calculatedNormalCost -
            calculatedDuplexCost
        );


    // ----------------------------------------------------
    // Display values
    // ----------------------------------------------------

    bwCost.textContent =
        "₹" +
        calculatedBWCost.toFixed(2);


    colorCost.textContent =
        "₹" +
        calculatedColorCost.toFixed(2);


    normalCost.textContent =
        "₹" +
        calculatedNormalCost.toFixed(2);


    duplexCost.textContent =
        "₹" +
        calculatedDuplexCost.toFixed(2);


    estimatedSaving.textContent =
        "₹" +
        saving.toFixed(2);


    // ----------------------------------------------------
    // Recommendation
    // ----------------------------------------------------

    if (
        calculatedDuplexCost <
        calculatedNormalCost
    ) {

        recommendationText.textContent =
            "Duplex printing is recommended because it can reduce the estimated printing cost and paper usage.";

    } else {

        recommendationText.textContent =
            "Standard printing may be more suitable based on the rates you entered.";
    }


    // ----------------------------------------------------
    // Show result
    // ----------------------------------------------------

    costResult.style.display =
        "block";


    costResult.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });


    console.log(
        "Cost calculation completed:",
        {
            total,
            bwPages,
            colorPages,
            blankPages,
            bwRate,
            colorRate,
            duplexRate,
            normalCost:
                calculatedNormalCost,
            duplexCost:
                calculatedDuplexCost,
            saving
        }
    );
}
    // ========================================================
    // CHECK ELEMENTS
    // ========================================================

    console.log("PrintWise AI frontend loaded.");

    console.log({
        pdfInput,
        uploadBox,
        filePreview,
        analyzeButton,
        resultSection,
        downloadBW,
        downloadColor,
        downloadPrintable
    });


    // ========================================================
    // VARIABLES
    // ========================================================

    let selectedFile = null;

    let outputFiles = null;


    // ========================================================
    // INITIAL STATE
    // ========================================================

    analyzeButton.disabled = true;

    resultSection.style.display = "none";


    // ========================================================
    // SELECT PDF
    // ========================================================

    pdfInput.addEventListener(
        "change",
        function () {

            const file =
                pdfInput.files[0];

            if (!file) {
                return;
            }

            validatePDF(file);
        }
    );


    // ========================================================
    // VALIDATE PDF
    // ========================================================

    function validatePDF(file) {

        clearMessage();


        const isPDF =
            file.type === "application/pdf" ||
            file.name
                .toLowerCase()
                .endsWith(".pdf");


        if (!isPDF) {

            showMessage(
                "Please select a valid PDF file.",
                "error"
            );

            resetFile();

            return;
        }


        const maxSize =
            20 * 1024 * 1024;


        if (file.size > maxSize) {

            showMessage(
                "File size must be less than 20 MB.",
                "error"
            );

            resetFile();

            return;
        }


        selectedFile = file;


        console.log(
            "Selected PDF:",
            file.name
        );


        displayFile(file);
    }


    // ========================================================
    // DISPLAY SELECTED FILE
    // ========================================================

    function displayFile(file) {

        uploadBox.style.display =
            "none";


        filePreview.style.display =
            "flex";


        fileName.textContent =
            file.name;


        fileSize.textContent =
            formatFileSize(
                file.size
            );


        analyzeButton.disabled =
            false;


        analyzeButton.classList.add(
            "enabled"
        );


        console.log(
            "PDF ready for analysis."
        );
    }


    // ========================================================
    // FORMAT FILE SIZE
    // ========================================================

    function formatFileSize(bytes) {

        if (bytes === 0) {
            return "0 Bytes";
        }


        const units = [
            "Bytes",
            "KB",
            "MB",
            "GB"
        ];


        const index =
            Math.floor(
                Math.log(bytes) /
                Math.log(1024)
            );


        return (
            parseFloat(
                (
                    bytes /
                    Math.pow(
                        1024,
                        index
                    )
                ).toFixed(2)
            )
            +
            " " +
            units[index]
        );
    }


    // ========================================================
    // REMOVE FILE
    // ========================================================

    removeFile.addEventListener(
        "click",
        resetFile
    );


    function resetFile() {

        selectedFile = null;

        outputFiles = null;

        pdfInput.value = "";


        uploadBox.style.display =
            "flex";


        filePreview.style.display =
            "none";


        analyzeButton.disabled =
            true;


        analyzeButton.classList.remove(
            "enabled"
        );


        resultSection.style.display =
            "none";


        disableDownloadButtons();

        clearMessage();


        console.log(
            "PDF removed."
        );
    }


    // ========================================================
    // ANALYZE BUTTON
    // ========================================================

    analyzeButton.addEventListener(
        "click",
        analyzePDF
    );


    // ========================================================
    // ANALYZE PDF
    // ========================================================

    async function analyzePDF() {

        console.log(
            "Analyze button clicked."
        );


        if (!selectedFile) {

            showMessage(
                "Please select a PDF first.",
                "error"
            );

            return;
        }


        // ----------------------------------------------------
        // UI
        // ----------------------------------------------------

        analyzeButton.disabled =
            true;


        analyzeButton.textContent =
            "Analyzing PDF...";


        showMessage(
            "Uploading PDF and analyzing pages...",
            "success"
        );


        // ----------------------------------------------------
        // CREATE FORM DATA
        // ----------------------------------------------------

        const formData =
            new FormData();


        formData.append(
            "file",
            selectedFile
        );


        console.log(
            "Sending PDF to:",
            API_URL + "/analyze"
        );


        try {

            // ------------------------------------------------
            // SEND PDF TO FASTAPI
            // ------------------------------------------------

            const response =
                await fetch(
                    API_URL + "/analyze",
                    {
                        method: "POST",
                        body: formData
                    }
                );


            console.log(
                "Server response:",
                response.status
            );


            // ------------------------------------------------
            // READ RESPONSE
            // ------------------------------------------------

            const responseText =
                await response.text();


            console.log(
                "Raw API response:",
                responseText
            );


            let result;


            try {

                result =
                    JSON.parse(
                        responseText
                    );

            } catch (jsonError) {

                throw new Error(
                    "Server returned invalid JSON."
                );
            }


            // ------------------------------------------------
            // SERVER ERROR
            // ------------------------------------------------

            if (!response.ok) {

                throw new Error(
                    result.detail ||
                    "PDF analysis failed."
                );
            }


            // ------------------------------------------------
            // CHECK RESULT
            // ------------------------------------------------

            console.log(
                "Python API result:",
                result
            );


            if (
                result.success === false
            ) {

                throw new Error(
                    result.message ||
                    "PDF analysis failed."
                );
            }


            // ------------------------------------------------
            // SAVE OUTPUT FILES
            // ------------------------------------------------

            outputFiles =
                result.output_files || {};


            console.log(
                "Generated PDF files:",
                outputFiles
            );


            // ------------------------------------------------
            // DISPLAY RESULTS
            // ------------------------------------------------

            showResults(result);


            // ------------------------------------------------
            // ENABLE DOWNLOADS
            // ------------------------------------------------

            enableDownloadButtons();


            showMessage(
                "PDF analyzed successfully!",
                "success"
            );


        } catch (error) {

            console.error(
                "PDF analysis error:",
                error
            );


            showMessage(
                "Unable to analyze PDF: " +
                error.message,
                "error"
            );


        } finally {

            analyzeButton.disabled =
                false;


            analyzeButton.textContent =
                "Analyze PDF";
        }
    }


    // ========================================================
    // SHOW RESULTS
    // ========================================================

function showResults(result) {

    resultSection.style.display = "block";


    document.getElementById(
        "totalPages"
    ).textContent =
        result.total_pages;


    document.getElementById(
        "bwPages"
    ).textContent =
        result.black_white_count;


    document.getElementById(
        "colorPages"
    ).textContent =
        result.color_count;


    document.getElementById(
        "blankPages"
    ).textContent =
        result.blank_count;


    document.getElementById(
        "planBW"
    ).textContent =
        result.black_white_count +
        " pages";


    document.getElementById(
        "planColor"
    ).textContent =
        result.color_count +
        " pages";


    document.getElementById(
        "planBlank"
    ).textContent =
        result.blank_count +
        " pages";


    // ==========================================
    // SAVE ANALYSIS FOR SHOP COMPARISON
    // ==========================================

    const printAnalysis = {

        totalPages:
            result.total_pages,

        blackWhitePages:
            result.black_white_count,

        colorPages:
            result.color_count,

        blankPages:
            result.blank_count

    };


    localStorage.setItem(
        "printWiseAnalysis",
        JSON.stringify(printAnalysis)
    );


    resultSection.scrollIntoView({
        behavior: "smooth"
    });


    enableDownloadButtons();

}

    // ========================================================
    // ENABLE DOWNLOAD BUTTONS
    // ========================================================

    function enableDownloadButtons() {

    console.log(
        "Checking generated PDF files..."
    );

    console.log(
        "outputFiles:",
        outputFiles
    );


    if (!outputFiles) {

        console.error(
            "outputFiles is missing."
        );

        return;
    }


    // ============================================
    // B&W PDF
    // ============================================

    if (
        outputFiles.black_white_pdf
    ) {

        downloadBW.disabled = false;

        downloadBW.classList.add(
            "available"
        );


        document.getElementById(
            "bwStatus"
        ).textContent =
            "✓ Ready to download";


    } else {

        downloadBW.disabled = true;

        downloadBW.classList.remove(
            "available"
        );


        document.getElementById(
            "bwStatus"
        ).textContent =
            "No B&W pages found";
    }


    // ============================================
    // COLOR PDF
    // ============================================

    if (
        outputFiles.color_pdf
    ) {

        downloadColor.disabled = false;

        downloadColor.classList.add(
            "available"
        );


        document.getElementById(
            "colorStatus"
        ).textContent =
            "✓ Ready to download";


    } else {

        downloadColor.disabled = true;

        downloadColor.classList.remove(
            "available"
        );


        document.getElementById(
            "colorStatus"
        ).textContent =
            "No color pages found";
    }


    // ============================================
    // PRINTABLE PDF
    // ============================================

    if (
        outputFiles.printable_pdf
    ) {

        downloadPrintable.disabled = false;

        downloadPrintable.classList.add(
            "available"
        );


        document.getElementById(
            "printableStatus"
        ).textContent =
            "✓ Ready to download";


    } else {

        downloadPrintable.disabled = true;

        downloadPrintable.classList.remove(
            "available"
        );


        document.getElementById(
            "printableStatus"
        ).textContent =
            "No printable pages found";
    }


    console.log(
        "Download buttons updated."
    );
}

    // ========================================================
    // DISABLE DOWNLOAD BUTTONS
    // ========================================================

    function disableDownloadButtons() {

        downloadBW.disabled =
            true;

        downloadColor.disabled =
            true;

        downloadPrintable.disabled =
            true;
    }


    // ========================================================
    // B&W DOWNLOAD
    // ========================================================

    downloadBW.addEventListener(
        "click",
        function () {

            downloadPDF(
                outputFiles?.black_white_pdf,
                "black-white-pages.pdf"
            );
        }
    );


    // ========================================================
    // COLOR DOWNLOAD
    // ========================================================

    downloadColor.addEventListener(
        "click",
        function () {

            downloadPDF(
                outputFiles?.color_pdf,
                "color-pages.pdf"
            );
        }
    );


    // ========================================================
    // PRINTABLE DOWNLOAD
    // ========================================================

    downloadPrintable.addEventListener(
        "click",
        function () {

            downloadPDF(
                outputFiles?.printable_pdf,
                "printable-pages.pdf"
            );
        }
    );


    // ========================================================
    // DOWNLOAD PDF
    // ========================================================

    function downloadPDF(
        url,
        filename
    ) {

        if (!url) {

            showMessage(
                "This PDF is not available.",
                "error"
            );

            return;
        }


        console.log(
            "Downloading:",
            url
        );


        // ----------------------------------------------------
        // Convert localhost URL if necessary
        // ----------------------------------------------------

        let downloadURL =
            url;


        if (
            url.startsWith("/outputs/")
        ) {

            downloadURL =
                API_URL + url;
        }


        // ----------------------------------------------------
        // CREATE DOWNLOAD LINK
        // ----------------------------------------------------

        const link =
            document.createElement("a");


        link.href =
            downloadURL;


        link.download =
            filename;


        link.target =
            "_blank";


        document.body.appendChild(
            link
        );


        link.click();


        document.body.removeChild(
            link
        );
    }


    // ========================================================
    // MESSAGE
    // ========================================================

    function showMessage(
        message,
        type
    ) {

        uploadMessage.textContent =
            message;


        uploadMessage.className =
            "upload-message " + type;
    }


    // ========================================================
    // CLEAR MESSAGE
    // ========================================================

    function clearMessage() {

        uploadMessage.textContent =
            "";


        uploadMessage.className =
            "upload-message";
    }

});