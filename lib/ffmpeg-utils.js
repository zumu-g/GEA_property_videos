'use strict';

const ffmpeg = require('fluent-ffmpeg');
const { execSync } = require('child_process');

// Check once whether drawtext filter is available
let _drawtextAvailable = null;
function isDrawtextAvailable() {
  if (_drawtextAvailable === null) {
    try {
      const out = execSync('ffmpeg -filters 2>/dev/null', { encoding: 'utf8' });
      _drawtextAvailable = out.includes('drawtext');
    } catch {
      _drawtextAvailable = false;
    }
  }
  return _drawtextAvailable;
}

/**
 * Probe an image file to get its dimensions.
 * @param {string} filePath - Absolute path to the image.
 * @returns {Promise<{width: number, height: number}>}
 */
function probeImage(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const stream = metadata.streams.find((s) => s.codec_type === 'video');
      if (!stream) return reject(new Error('No video stream found in ' + filePath));
      resolve({ width: stream.width, height: stream.height });
    });
  });
}

/**
 * Build an array of drawtext filter strings for property info overlays.
 *
 * @param {Object} options - { addressText, priceText, agentText }
 * @param {number} outputWidth
 * @param {number} outputHeight
 * @returns {string[]} Array of drawtext filter strings.
 */
function buildTextOverlays(options, outputWidth, outputHeight) {
  const { addressText, priceText, agentText } = options || {};
  const filters = [];

  if (!isDrawtextAvailable()) {
    return filters;
  }

  const fontSize = Math.round((48 / 1080) * outputWidth);
  const fontfile = '/System/Library/Fonts/Helvetica.ttc';

  const escape = (text) =>
    text
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "'\\\\\\''")
      .replace(/:/g, '\\:')
      .replace(/%/g, '%%');

  if (addressText) {
    filters.push(
      `drawtext=fontfile='${fontfile}':text='${escape(addressText)}'` +
        `:fontsize=${fontSize}:fontcolor=white:borderw=3:bordercolor=black` +
        `:x=(w-text_w)/2:y=h-180`
    );
  }

  if (priceText) {
    filters.push(
      `drawtext=fontfile='${fontfile}':text='${escape(priceText)}'` +
        `:fontsize=${fontSize}:fontcolor=white:borderw=3:bordercolor=black` +
        `:x=(w-text_w)/2:y=h-120`
    );
  }

  if (agentText) {
    filters.push(
      `drawtext=fontfile='${fontfile}':text='${escape(agentText)}'` +
        `:fontsize=${fontSize}:fontcolor=white:borderw=3:bordercolor=black` +
        `:x=(w-text_w)/2:y=h-60`
    );
  }

  return filters;
}

/**
 * Build a scale + pad filter string that fits source into target dimensions
 * while preserving aspect ratio with black bars.
 *
 * @param {number} targetWidth
 * @param {number} targetHeight
 * @returns {string}
 */
function buildScalePadFilter(targetWidth, targetHeight) {
  return (
    `scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease,` +
    `pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:black`
  );
}

module.exports = {
  probeImage,
  buildTextOverlays,
  buildScalePadFilter,
};
