// pdf-parse v2 exports an OBJECT, not a function directly.
// We must use the `.default` property to get the actual parse function.
const pdfParseModule = require("pdf-parse");
const pdfParse = pdfParseModule.default || pdfParseModule;

/**
 * POST /api/cv/upload
 * Receives a PDF file via multer memoryStorage,
 * extracts text using pdf-parse, returns it as JSON.
 */
exports.uploadCV = async (req, res) => {
  try {
    // [DEBUG] Confirm file arrived at backend
    console.log("📄 CV Upload received. File info:", req.file
      ? { originalname: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size }
      : "NO FILE"
    );

    if (!req.file) {
      return res.status(400).json({ message: "No CV file uploaded." });
    }

    if (!req.file.mimetype.includes("pdf")) {
      return res.status(400).json({
        message: "Only PDF files are supported. Please upload a .pdf file."
      });
    }

    // Verify pdfParse is callable
    if (typeof pdfParse !== "function") {
      console.error("❌ pdf-parse did not resolve to a function. Module keys:", Object.keys(pdfParseModule));
      return res.status(500).json({ message: "PDF parsing library not available. Check server setup." });
    }

    // Parse PDF text from in-memory buffer
    const pdfData = await pdfParse(req.file.buffer);
    const rawText = pdfData.text;

    // [DEBUG] Log extracted text length
    console.log("✅ PDF parsed. Extracted text length:", rawText ? rawText.length : 0);

    if (!rawText || rawText.trim() === "") {
      return res.status(400).json({
        message: "Could not extract text from the PDF. The file may be scanned/image-only. Please use a text-based PDF."
      });
    }

    // Limit to 3000 chars to keep AI prompts efficient
    const cvText = rawText.trim().slice(0, 3000);

    return res.status(200).json({
      message: "CV parsed successfully",
      text: cvText,
    });

  } catch (error) {
    console.error("❌ CV Parsing Error:", error.message);
    return res.status(500).json({
      message: "Server error during CV parsing",
      error: error.message
    });
  }
};
