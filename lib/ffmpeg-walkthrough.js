'use strict';

const ffmpeg = require('fluent-ffmpeg');
const { buildTextOverlays } = require('./ffmpeg-utils');

/**
 * Generate a walkthrough-style video from multiple images with xfade transitions.
 *
 * @param {Object} options
 * @param {string[]}  options.imagePaths
 * @param {string}    options.outputPath
 * @param {{width: number, height: number}} options.format
 * @param {number}   [options.durationPerImage=4]     - seconds each image is shown
 * @param {number}   [options.transitionDuration=1]    - seconds for each xfade
 * @param {string}   [options.transitionStyle='fade']  - xfade transition name
 * @param {string}   [options.musicPath]
 * @param {string}   [options.addressText]
 * @param {string}   [options.priceText]
 * @param {string}   [options.agentText]
 * @param {Function} [options.progressCallback]        - called with percent (0-100)
 * @returns {Promise<void>}
 */
function generateWalkthroughVideo(options) {
  const {
    imagePaths,
    outputPath,
    format,
    durationPerImage = 4,
    transitionDuration = 1,
    transitionStyle = 'fade',
    musicPath,
    addressText,
    priceText,
    agentText,
    progressCallback,
  } = options;

  if (!imagePaths || imagePaths.length === 0) {
    return Promise.reject(new Error('No image paths provided'));
  }

  const { width: W, height: H } = format;
  const N = imagePaths.length;

  return new Promise((resolve, reject) => {
    let cmd = ffmpeg();

    // Add each image as an input with -loop 1 -t durationPerImage
    for (const imgPath of imagePaths) {
      cmd = cmd.input(imgPath).inputOptions(['-loop', '1', '-t', String(durationPerImage)]);
    }

    const filterParts = [];

    // Step a: Scale/pad each input to target resolution
    for (let i = 0; i < N; i++) {
      filterParts.push(
        `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,` +
          `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1[img_${i}]`
      );
    }

    let lastStream;

    if (N === 1) {
      // Single image: no xfade needed
      lastStream = 'img_0';
    } else {
      // Step b: Chain xfade filters between consecutive streams
      // xfade i (0-indexed): offset = (i+1)*D - (i+1)*T
      let prevLabel = 'img_0';

      for (let i = 0; i < N - 1; i++) {
        const offset = (i + 1) * durationPerImage - (i + 1) * transitionDuration;
        const outLabel = i === N - 2 ? 'vxfade' : `v${String(i).padStart(2, '0')}`;

        filterParts.push(
          `[${prevLabel}][img_${i + 1}]xfade=transition=${transitionStyle}` +
            `:duration=${transitionDuration}:offset=${offset}[${outLabel}]`
        );

        prevLabel = outLabel;
      }

      lastStream = prevLabel;
    }

    // Step c: Apply text overlays
    const textFilters = buildTextOverlays({ addressText, priceText, agentText }, W, H);

    if (textFilters.length > 0) {
      const textChain = textFilters.join(',');
      filterParts.push(`[${lastStream}]${textChain}[texted]`);
      lastStream = 'texted';
    }

    // Pixel format
    filterParts.push(`[${lastStream}]format=yuv420p[outv]`);

    const complexFilter = filterParts.join(';');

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
    ];

    if (musicPath) {
      outputOpts.push('-map', `${N}:a`, '-c:a', 'aac', '-shortest');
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

module.exports = { generateWalkthroughVideo };
