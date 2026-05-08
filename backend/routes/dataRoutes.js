const express = require("express");
const router = express.Router();
const multer = require("multer");
const { saveJobInfo, uploadCV, getResults } = require("../controllers/dataController");

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname),
});
const upload = multer({ storage });

router.post("/job", saveJobInfo);
router.post("/upload-cv", upload.single("cvFile"), uploadCV);
router.get("/results", getResults);

module.exports = router;
