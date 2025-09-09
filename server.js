const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegStatic = require('ffmpeg-static');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeOriginal = file.originalname.replace(/[^a-zA-Z0-9_.-]/g, '_');
    cb(null, `${timestamp}_${safeOriginal}`);
  }
});

const upload = multer({ storage });

app.use(cors());
app.use(express.json());

// Serve static files
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

// Handle form submission with audio upload
// Expects multipart/form-data with fields: name, age, gender, bmi, audio
app.post('/api/submit', upload.single('audio'), async (req, res) => {
  try {
    const { name, age, gender, bmi } = req.body;
    const audioFile = req.file;

    if (!name || !age || !gender || !bmi) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!audioFile) {
      return res.status(400).json({ error: 'Audio file is required' });
    }

    // Convert uploaded file to WAV using ffmpeg
    ffmpeg.setFfmpegPath(ffmpegStatic);
    const inputPath = audioFile.path; // e.g., uploads/123_name.webm
    const baseName = path.parse(inputPath).name; // 123_name
    const wavPath = path.join(uploadsDir, `${baseName}.wav`);

    await new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .toFormat('wav')
        .on('error', (err) => reject(err))
        .on('end', () => resolve())
        .save(wavPath);
    });

    // Remove original non-wav file after conversion succeeds
    try { fs.unlinkSync(inputPath); } catch (_) {}

    // Persist metadata alongside WAV file path
    const record = {
      id: Date.now().toString(),
      name,
      age: Number(age),
      gender,
      bmi: Number(bmi),
      audioPath: path.relative(__dirname, wavPath),
      originalFileName: audioFile.originalname,
      storedFileName: path.basename(wavPath),
      uploadedAt: new Date().toISOString()
    };

    const dbPath = path.join(__dirname, 'uploads', 'submissions.json');
    let db = [];
    try {
      if (fs.existsSync(dbPath)) {
        const raw = fs.readFileSync(dbPath, 'utf8');
        db = JSON.parse(raw || '[]');
      }
    } catch (e) {
      // If JSON parse fails, reset db
      db = [];
    }
    db.push(record);
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');

    res.json({ success: true, id: record.id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});


