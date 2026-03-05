const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const config = require('./config');

const app = express();

// ---------------------------------------------------------------------------
// Ensure required directories exist
// ---------------------------------------------------------------------------
[config.UPLOAD_DIR, config.OUTPUT_DIR, config.MUSIC_DIR].forEach((dir) => {
  fs.mkdirSync(dir, { recursive: true });
});

// ---------------------------------------------------------------------------
// Check ffmpeg / ffprobe availability
// ---------------------------------------------------------------------------
const ffmpeg = require('fluent-ffmpeg');

ffmpeg.getAvailableFormats((err) => {
  if (err) {
    console.warn(
      'WARNING: ffmpeg/ffprobe not found on PATH. Video generation will fail until they are installed.'
    );
  } else {
    console.log('ffmpeg detected and available.');
  }
});

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// In-memory job store
// ---------------------------------------------------------------------------
const jobs = new Map();

// ---------------------------------------------------------------------------
// Multer configuration
// ---------------------------------------------------------------------------
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const jobId = _req._jobId || (_req._jobId = uuidv4());
    const dir = path.join(config.UPLOAD_DIR, jobId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e4)}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  if (config.ALLOWED_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${file.mimetype} is not allowed. Accepted: ${config.ALLOWED_TYPES.join(', ')}`));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: config.MAX_FILE_SIZE,
    files: config.MAX_FILES,
  },
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// POST /api/generate
app.post('/api/generate', upload.array('images', config.MAX_FILES), (req, res) => {
  try {
    const jobId = req._jobId || uuidv4();
    const files = req.files;

    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No images uploaded.' });
    }

    const {
      mode,
      type,
      format = 'instagram-square',
      duration,
      transition = 'fade',
      transitionDuration,
      music = '',
      kenBurnsStyle,
      kenburns,
      addressText,
      address,
      priceText,
      price,
      agentText,
      agent,
    } = req.body;

    // Normalize field names (frontend may send shorter names)
    const videoMode = mode || type || 'social';
    const kenBurns = kenBurnsStyle || kenburns || 'zoom-in';
    const addrText = addressText || address || '';
    const prcText = priceText || price || '';
    const agtText = agentText || agent || '';
    const durationPerImage = Number(duration) || config.DEFAULT_DURATION_PER_IMAGE;
    const transDuration = Number(transitionDuration) || config.DEFAULT_TRANSITION_DURATION;

    // Validate format
    if (!config.FORMATS[format]) {
      return res.status(400).json({ error: `Unknown format: ${format}. Available: ${Object.keys(config.FORMATS).join(', ')}` });
    }

    // Validate transition (only for walkthrough mode)
    if (videoMode === 'walkthrough' && !config.TRANSITIONS.includes(transition)) {
      return res.status(400).json({ error: `Unknown transition: ${transition}. Available: ${config.TRANSITIONS.join(', ')}` });
    }

    // Resolve music path (if provided)
    let musicPath = null;
    if (music) {
      musicPath = path.join(config.MUSIC_DIR, path.basename(music));
      if (!fs.existsSync(musicPath)) {
        musicPath = null;
      }
    }

    const imagePaths = files.map((f) => f.path);
    const outputPath = path.join(config.OUTPUT_DIR, `${jobId}.mp4`);
    const formatDims = config.FORMATS[format];

    // Register the job
    jobs.set(jobId, {
      status: 'processing',
      progress: 0,
      error: null,
      createdAt: Date.now(),
    });

    const progressCallback = (percent) => {
      const job = jobs.get(jobId);
      if (job) {
        job.progress = Math.min(100, Math.round(percent));
      }
    };

    const onComplete = () => {
      const job = jobs.get(jobId);
      if (job) {
        job.status = 'done';
        job.progress = 100;
      }
    };

    const onError = (error) => {
      const job = jobs.get(jobId);
      if (job) {
        job.status = 'error';
        job.error = error.message || String(error);
      }
      console.error(`Job ${jobId} failed:`, error);
    };

    // Kick off the appropriate pipeline (async, non-blocking)
    if (videoMode === 'walkthrough') {
      const { generateWalkthroughVideo } = require(path.join(__dirname, 'lib', 'ffmpeg-walkthrough'));
      generateWalkthroughVideo({
        imagePaths,
        outputPath,
        format: formatDims,
        durationPerImage,
        transitionDuration: transDuration,
        transitionStyle: transition,
        musicPath,
        addressText: addrText,
        priceText: prcText,
        agentText: agtText,
        progressCallback,
      }).then(onComplete).catch(onError);
    } else {
      const { generateSocialVideo } = require(path.join(__dirname, 'lib', 'ffmpeg-social'));
      generateSocialVideo({
        imagePath: imagePaths[0],
        outputPath,
        format: formatDims,
        duration: durationPerImage,
        kenBurnsStyle: kenBurns,
        musicPath,
        addressText: addrText,
        priceText: prcText,
        agentText: agtText,
        progressCallback,
      }).then(onComplete).catch(onError);
    }

    return res.json({ jobId });
  } catch (err) {
    console.error('Generate error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/status/:jobId
app.get('/api/status/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found.' });
  }
  return res.json({
    status: job.status,
    progress: job.progress,
    error: job.error,
  });
});

// GET /api/download/:jobId
app.get('/api/download/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found.' });
  }
  if (job.status !== 'done') {
    return res.status(400).json({ error: 'Job is not complete yet.' });
  }

  const filePath = path.join(config.OUTPUT_DIR, `${req.params.jobId}.mp4`);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Output file not found.' });
  }

  return res.download(filePath, `property-video-${req.params.jobId}.mp4`);
});

// GET /api/music
app.get('/api/music', (_req, res) => {
  try {
    if (!fs.existsSync(config.MUSIC_DIR)) {
      return res.json([]);
    }
    const files = fs.readdirSync(config.MUSIC_DIR).filter((f) => {
      const ext = path.extname(f).toLowerCase();
      return ['.mp3', '.wav', '.aac', '.m4a', '.ogg'].includes(ext);
    });
    return res.json(files);
  } catch (err) {
    console.error('Error listing music:', err);
    return res.json([]);
  }
});

// ---------------------------------------------------------------------------
// Multer error handler
// ---------------------------------------------------------------------------
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Cleanup interval – remove jobs older than JOB_TTL every 5 minutes
// ---------------------------------------------------------------------------
setInterval(() => {
  const now = Date.now();
  for (const [jobId, job] of jobs.entries()) {
    if (now - job.createdAt > config.JOB_TTL) {
      // Remove upload directory
      const uploadDir = path.join(config.UPLOAD_DIR, jobId);
      fs.rm(uploadDir, { recursive: true, force: true }, (err) => {
        if (err) console.warn(`Cleanup: failed to remove ${uploadDir}`, err.message);
      });

      // Remove output file
      const outputFile = path.join(config.OUTPUT_DIR, `${jobId}.mp4`);
      fs.rm(outputFile, { force: true }, (err) => {
        if (err) console.warn(`Cleanup: failed to remove ${outputFile}`, err.message);
      });

      jobs.delete(jobId);
      console.log(`Cleanup: removed expired job ${jobId}`);
    }
  }
}, 5 * 60 * 1000);

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
app.listen(config.PORT, () => {
  console.log(`GEA Property Video server running on http://localhost:${config.PORT}`);
});
