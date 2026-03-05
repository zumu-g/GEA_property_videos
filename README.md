# GEA Property Video Generator

Create stunning property videos from images for social media and property walkthroughs.

## Features

### Social Post Videos
- Upload multiple property images (bulk upload supported)
- Generates a separate Ken Burns effect video for each image
- Choose format: Instagram Square (1080x1080), TikTok/Reels (1080x1920), Landscape (1920x1080)
- Ken Burns styles: Zoom In, Zoom Out, Pan Left, Pan Right
- Configurable duration: 3s, 6s, 10s, 15s
- Batch processing with per-image progress tracking

### Property Walkthrough Videos
- Combine multiple images into a single walkthrough video
- Drag-to-reorder image sequence
- Transition styles: Fade, Slide Right, Slide Left, Circle Crop, Dissolve, Wipe Left
- Configurable duration per image and transition timing

### Both Modes Support
- Background music (drop `.mp3` files into `public/music/`)
- Text overlays: property address, price, agent name (requires FFmpeg with freetype)
- Video preview in browser
- Direct download

## Setup

### Prerequisites
- Node.js 18+
- FFmpeg (`brew install ffmpeg` on macOS)

### Install & Run
```bash
npm install
npm start
# Open http://localhost:3000
```

### Development
```bash
npm run dev  # auto-restart on file changes
```

## Project Structure
```
server.js              # Express API server
config.js              # Configuration (formats, limits, paths)
lib/
  ffmpeg-social.js     # Ken Burns single-image video pipeline
  ffmpeg-walkthrough.js # Multi-image slideshow pipeline
  ffmpeg-utils.js      # Shared FFmpeg helpers
public/
  index.html           # Web UI
  css/style.css        # Dark theme styling
  js/app.js            # Frontend logic
  music/               # Background music tracks (.mp3)
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/generate` | Upload images + options, returns `{ jobId }` |
| GET | `/api/status/:jobId` | Check job progress `{ status, progress, error }` |
| GET | `/api/download/:jobId` | Download finished video |
| GET | `/api/music` | List available background music files |
