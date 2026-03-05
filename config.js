const path = require('path');

module.exports = {
  PORT: process.env.PORT || 3000,
  UPLOAD_DIR: path.join(__dirname, 'uploads'),
  OUTPUT_DIR: path.join(__dirname, 'output'),
  MUSIC_DIR: path.join(__dirname, 'public', 'music'),
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  MAX_FILES: 20,
  ALLOWED_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
  JOB_TTL: 30 * 60 * 1000,
  FORMATS: {
    'instagram-square': { width: 1080, height: 1080 },
    'tiktok-vertical': { width: 1080, height: 1920 },
    'landscape': { width: 1920, height: 1080 },
  },
  KEN_BURNS_STYLES: ['zoom-in', 'zoom-out', 'pan-left', 'pan-right'],
  TRANSITIONS: ['fade', 'slideright', 'slideleft', 'circlecrop', 'dissolve', 'wipeleft'],
  DEFAULT_DURATION_PER_IMAGE: 4,
  DEFAULT_TRANSITION_DURATION: 1,
};
