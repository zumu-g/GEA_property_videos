# Resume Prompt for Next Session

Copy/paste this to pick up where we left off:

---

We're working on the GEA Property Video Generator. Here's where things stand:

**What's built and working:**
- Full Node.js/Express app that generates property videos from images using FFmpeg
- Two modes: Social Post (bulk Ken Burns videos) and Property Walkthrough (multi-image slideshow with transitions)
- Web UI at http://localhost:3000 with dark theme, drag-drop upload, batch processing
- Both modes tested end-to-end and generating videos successfully

**What needs attention next:**
1. Text overlays don't work yet - need `ffmpeg-full` or FFmpeg compiled with freetype/libass for drawtext filter
2. No background music files included yet - need royalty-free tracks in `public/music/`
3. Could add: watermark/logo overlay, video aspect ratio preview before generating, progress percentage for social batch (currently shows 0% then jumps to done)
4. Could add: ability to download all batch videos as a zip
5. The UI could use polish - maybe add a "clear all" button for thumbnails, better mobile responsiveness
6. Haven't pushed to git yet (or if we did, we can check `git log`)

**To run:** `npm start` then open http://localhost:3000

**Repo:** https://github.com/zumu-g/GEA_property_videos.git
