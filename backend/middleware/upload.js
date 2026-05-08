const multer = require("multer");

// Use memory storage to process files directly without saving to disk
const storage = multer.memoryStorage();
const upload = multer({ storage });

module.exports = upload;
