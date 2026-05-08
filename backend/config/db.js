const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    // NOTE: useNewUrlParser & useUnifiedTopology are removed in Mongoose 7+
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ MongoDB Connected");
  } catch (err) {
    // Log the error but do NOT exit — keeps server alive so routes return 500
    // instead of a silent network failure on the frontend
    console.error("❌ MongoDB Connection Error:", err.message);
    console.error("⚠️  Server will continue running. DB-dependent routes will return 500.");
  }
};

module.exports = connectDB;
