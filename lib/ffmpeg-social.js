'use strict';

const ffmpeg = require('fluent-ffmpeg');
const { buildTextOverlays } = require('./ffmpeg-utils');

/**
 * Generate a single-image social-media video with Ken Burns effect.
 *
 * @param {Object} options
 * @param {string}   options.imagePath
 * @param {string}   options.outputPath
 * @param {{width: number, height: number}} options.format
 * @param {number}   options.duration        - seconds
 * @param {string}   options.kenBurnsStyle   - 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right'
 * @param {string}  [options.musicPath]
 * @param {string}  [options.addressText]
 * @param {string}  [options.priceText]
 * @param {string}  [options.agentText]
 * @param {Function}[options.progressCallback] - called with percent (0-100)
 * @returns {Promise<void>}
 */
function generateSocialVideo(options) {
  const {
    imagePath,
    outputPath,
    format,
    duration,
    kenBurnsStyle,
    musicPath,
    addressText,
    priceText,
    agentText,
    progressCallback,
  } = options;

  const { width: W, height: H } = format;
  const fps = 30;
  const totalFrames = duration * fps;

  // Intermediate size for quality (2x target)
  const interW = W * 2;
  const interH = H * 2;

  // Build zoompan expression based on kenBurnsStyle
  let zoomExpr, xExpr, yExpr;

  switch (kenBurnsStyle) {
    case 'zoom-out':
      zoomExpr = `if(eq(on\\,1)\\,1.5\\,max(zoom-0.0015\\,1))`;
      xExpr = `iw/2-(iw/zoom/2)`;
      yExpr = `ih/2-(ih/zoom/2)`;
      break;
    case 'pan-left':
      zoomExpr = `1.2`;
      xExpr = `(iw-iw/zoom)*(1-on/${totalFrames})`;
      yExpr = `ih/2-(ih/zoom/2)`;
      break;
    case 'pan-right':
      zoomExpr = `1.2`;
      xExpr = `(iw-iw/zoom)*on/${totalFrames}`;
      yExpr = `ih/2-(ih/zoom/2)`;
      break;
    case 'zoom-in':
    default:
      zoomExpr = `min(zoom+0.0015\\,1.5)`;
      xExpr = `iw/2-(iw/zoom/2)`;
      yExpr = `ih/2-(ih/zoom/2)`;
      break;
  }

  // Build filter chain
  const filterParts = [];

  // 1. Scale input to larger intermediate size
  filterParts.push(`[0:v]scale=${interW}:${interH}:force_original_aspect_ratio=decrease,pad=${interW}:${interH}:(ow-iw)/2:(oh-ih)/2:black[scaled]`);

  // 2. Zoompan
  filterParts.push(
    `[scaled]zoompan=z='${zoomExpr}':x='${xExpr}':y='${yExpr}'` +
      `:s=${W}x${H}:fps=${fps}:d=${totalFrames}[zoomed]`
  );

  // 3. Text overlays
  const textFilters = buildTextOverlays({ addressText, priceText, agentText }, W, H);
  let lastLabel = 'zoomed';

  if (textFilters.length > 0) {
    const textChain = textFilters.join(',');
    filterParts.push(`[${lastLabel}]${textChain}[texted]`);
    lastLabel = 'texted';
  }

  // 4. Pixel format
  filterParts.push(`[${lastLabel}]format=yuv420p[outv]`);

  const complexFilter = filterParts.join(';');

  return new Promise((resolve, reject) => {
    let cmd = ffmpeg();

    // Image input with loop
    cmd = cmd.input(imagePath).inputOptions(['-loop', '1']);

    // Music input if provided
    if (musicPath) {
      cmd = cmd.input(musicPath);
    }

    cmd = cmd.complexFilter(complexFilter);

    // Output options
    const outputOpts = [
      '-map', '[outv]',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '23',
      '-t', String(duration),
    ];

    if (musicPath) {
      outputOpts.push('-map', '1:a', '-c:a', 'aac', '-shortest');
    }

    cmd = cmd.outputOptions(outputOpts);

    cmd
      .output(outputPath)
      .on('progress', (progress) => {
        if (progressCallback && progress.percent != null) {
          progressCallback(Math.min(100, Math.round(progress.percent)));
        }
      })
      .on('end', () => {
        if (progressCallback) progressCallback(100);
        resolve();
      })
      .on('error', (err) => {
        reject(err);
      })
      .run();
  });
}

module.exports = { generateSocialVideo };
