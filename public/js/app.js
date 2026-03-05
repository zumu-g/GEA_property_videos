(function () {
  'use strict';

  // ===== State =====
  let socialFiles = [];
  let walkthroughFiles = [];
  let activeBatchJobs = []; // { jobId, fileName, status, progress }

  // ===== DOM References =====
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const tabBtns = $$('.tab-btn');
  const tabPanels = $$('.tab-panel');

  // Social
  const socialDropzone = $('#social-dropzone');
  const socialFileInput = $('#social-file-input');
  const socialThumbnails = $('#social-thumbnails');
  const socialGenerateBtn = $('#social-generate-btn');
  const socialMusicSelect = $('#social-music');

  // Walkthrough
  const walkthroughDropzone = $('#walkthrough-dropzone');
  const walkthroughFileInput = $('#walkthrough-file-input');
  const walkthroughThumbnails = $('#walkthrough-thumbnails');
  const walkthroughGenerateBtn = $('#walkthrough-generate-btn');
  const walkthroughMusicSelect = $('#walkthrough-music');

  // Output
  const outputArea = $('#output-area');
  const progressContainer = $('#progress-container');
  const progressFill = $('#progress-fill');
  const progressPercent = $('#progress-percent');
  const progressLabel = $('#progress-label');
  const errorMessage = $('#error-message');
  const videoOutput = $('#video-output');
  const videoPlayer = $('#video-player');
  const downloadBtn = $('#download-btn');

  // ===== Tab Switching =====
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabBtns.forEach((b) => b.classList.remove('active'));
      tabPanels.forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      $(`#tab-${target}`).classList.add('active');
    });
  });

  // ===== Fetch Music =====
  async function loadMusic() {
    try {
      const res = await fetch('/api/music');
      if (!res.ok) return;
      const tracks = await res.json();
      const fragment = document.createDocumentFragment();
      tracks.forEach((track) => {
        const opt = document.createElement('option');
        opt.value = track.file || track.name || track;
        opt.textContent = track.name || track;
        fragment.appendChild(opt);
      });
      socialMusicSelect.appendChild(fragment.cloneNode(true));
      walkthroughMusicSelect.appendChild(fragment);
    } catch (e) {
      // Music endpoint not available
    }
  }

  loadMusic();

  // ===== Generic Dropzone Setup =====
  function setupDropzone(dropzone, fileInput, onFiles) {
    dropzone.addEventListener('click', (e) => {
      if (e.target.closest('.thumb-remove')) return;
      fileInput.click();
    });

    fileInput.addEventListener('change', () => {
      if (fileInput.files.length) {
        onFiles(fileInput.files);
        fileInput.value = '';
      }
    });

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('dragover');
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const files = e.dataTransfer.files;
      if (files.length) onFiles(files);
    });
  }

  // ===== Shared Thumbnail Renderer =====
  function renderThumbnails(container, fileArray, onUpdate) {
    container.innerHTML = '';
    fileArray.forEach((file, index) => {
      const item = document.createElement('div');
      item.className = 'thumbnail-item';
      item.draggable = true;
      item.dataset.index = index;

      const img = document.createElement('img');
      img.src = URL.createObjectURL(file);
      img.alt = `Image ${index + 1}`;

      const removeBtn = document.createElement('button');
      removeBtn.className = 'thumb-remove';
      removeBtn.textContent = '\u00d7';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileArray.splice(index, 1);
        onUpdate();
      });

      const indexLabel = document.createElement('span');
      indexLabel.className = 'thumb-index';
      indexLabel.textContent = index + 1;

      item.appendChild(img);
      item.appendChild(removeBtn);
      item.appendChild(indexLabel);

      // Drag-to-reorder
      item.addEventListener('dragstart', (e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', index.toString());
        requestAnimationFrame(() => item.classList.add('dragging'));
      });

      item.addEventListener('dragend', () => {
        item.classList.remove('dragging');
        container.querySelectorAll('.thumbnail-item').forEach((el) => {
          el.classList.remove('drag-over');
        });
      });

      item.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        item.classList.add('drag-over');
      });

      item.addEventListener('dragleave', () => {
        item.classList.remove('drag-over');
      });

      item.addEventListener('drop', (e) => {
        e.preventDefault();
        item.classList.remove('drag-over');
        const fromIndex = parseInt(e.dataTransfer.getData('text/plain'), 10);
        const toIndex = index;
        if (fromIndex === toIndex) return;
        const moved = fileArray.splice(fromIndex, 1)[0];
        fileArray.splice(toIndex, 0, moved);
        onUpdate();
      });

      container.appendChild(item);
    });
  }

  // ===== Social: bulk images =====
  function renderSocialThumbs() {
    renderThumbnails(socialThumbnails, socialFiles, renderSocialThumbs);
  }

  setupDropzone(socialDropzone, socialFileInput, (files) => {
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        socialFiles.push(file);
      }
    }
    renderSocialThumbs();
  });

  // ===== Walkthrough: multiple images =====
  function renderWalkthroughThumbs() {
    renderThumbnails(walkthroughThumbnails, walkthroughFiles, renderWalkthroughThumbs);
  }

  setupDropzone(walkthroughDropzone, walkthroughFileInput, (files) => {
    for (const file of files) {
      if (file.type.startsWith('image/')) {
        walkthroughFiles.push(file);
      }
    }
    renderWalkthroughThumbs();
  });

  // ===== Batch Results UI =====
  function createBatchResultsContainer() {
    let container = $('#batch-results');
    if (!container) {
      container = document.createElement('div');
      container.id = 'batch-results';
      container.className = 'batch-results';
      outputArea.querySelector('.card').appendChild(container);
    }
    container.innerHTML = '';
    return container;
  }

  function renderBatchProgress(container, jobs) {
    container.innerHTML = '';

    const heading = document.createElement('h3');
    const done = jobs.filter((j) => j.status === 'done').length;
    const errors = jobs.filter((j) => j.status === 'error').length;
    heading.textContent = `Processing: ${done}/${jobs.length} complete${errors ? ` (${errors} failed)` : ''}`;
    container.appendChild(heading);

    jobs.forEach((job) => {
      const row = document.createElement('div');
      row.className = 'batch-row';

      const name = document.createElement('span');
      name.className = 'batch-name';
      name.textContent = job.fileName;

      const status = document.createElement('span');
      status.className = 'batch-status batch-status--' + job.status;

      if (job.status === 'processing') {
        status.textContent = `${job.progress}%`;
      } else if (job.status === 'done') {
        status.innerHTML = '';
        const previewLink = document.createElement('a');
        previewLink.href = `/api/download/${job.jobId}`;
        previewLink.textContent = 'Preview';
        previewLink.className = 'batch-link';
        previewLink.addEventListener('click', (e) => {
          e.preventDefault();
          videoPlayer.src = `/api/download/${job.jobId}`;
          videoOutput.hidden = false;
          downloadBtn.href = `/api/download/${job.jobId}`;
        });
        const dlLink = document.createElement('a');
        dlLink.href = `/api/download/${job.jobId}`;
        dlLink.textContent = 'Download';
        dlLink.className = 'batch-link';
        dlLink.download = `social-video-${job.fileName}.mp4`;
        status.appendChild(previewLink);
        status.appendChild(document.createTextNode(' | '));
        status.appendChild(dlLink);
      } else if (job.status === 'error') {
        status.textContent = 'Failed';
        status.title = job.error || '';
      } else {
        status.textContent = 'Queued';
      }

      row.appendChild(name);
      row.appendChild(status);
      container.appendChild(row);
    });
  }

  // ===== Social Generate: batch mode =====
  socialGenerateBtn.addEventListener('click', async () => {
    if (socialFiles.length === 0) {
      showError('Please upload at least one image.');
      return;
    }

    resetOutput();
    socialGenerateBtn.disabled = true;
    outputArea.hidden = false;

    const batchContainer = createBatchResultsContainer();
    progressContainer.hidden = true;

    // Build a job for each image
    activeBatchJobs = socialFiles.map((file) => ({
      file,
      fileName: file.name,
      jobId: null,
      status: 'queued',
      progress: 0,
      error: null,
    }));

    renderBatchProgress(batchContainer, activeBatchJobs);

    // Process sequentially to avoid overloading ffmpeg
    for (const job of activeBatchJobs) {
      job.status = 'processing';
      renderBatchProgress(batchContainer, activeBatchJobs);

      try {
        const formData = new FormData();
        formData.append('type', 'social');
        formData.append('images', job.file);
        formData.append('format', $('#social-format').value);
        formData.append('duration', $('#social-duration').value);
        formData.append('kenburns', $('#social-kenburns').value);
        formData.append('music', socialMusicSelect.value);
        formData.append('address', $('#social-address').value);
        formData.append('price', $('#social-price').value);
        formData.append('agent', $('#social-agent').value);

        const res = await fetch('/api/generate', { method: 'POST', body: formData });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: 'Server error' }));
          throw new Error(err.error || `Server returned ${res.status}`);
        }

        const data = await res.json();
        job.jobId = data.jobId;

        // Poll until done
        await new Promise((resolve, reject) => {
          const interval = setInterval(async () => {
            try {
              const statusRes = await fetch(`/api/status/${job.jobId}`);
              const statusData = await statusRes.json();
              job.progress = statusData.progress || 0;

              if (statusData.status === 'done') {
                clearInterval(interval);
                job.status = 'done';
                job.progress = 100;
                renderBatchProgress(batchContainer, activeBatchJobs);
                resolve();
              } else if (statusData.status === 'error') {
                clearInterval(interval);
                job.status = 'error';
                job.error = statusData.error;
                renderBatchProgress(batchContainer, activeBatchJobs);
                resolve(); // continue to next image
              } else {
                renderBatchProgress(batchContainer, activeBatchJobs);
              }
            } catch (err) {
              clearInterval(interval);
              job.status = 'error';
              job.error = err.message;
              renderBatchProgress(batchContainer, activeBatchJobs);
              resolve();
            }
          }, 1000);
        });
      } catch (err) {
        job.status = 'error';
        job.error = err.message;
        renderBatchProgress(batchContainer, activeBatchJobs);
      }
    }

    socialGenerateBtn.disabled = false;
  });

  // ===== Walkthrough Generate: single video from all images =====
  walkthroughGenerateBtn.addEventListener('click', () => {
    if (walkthroughFiles.length === 0) {
      showError('Please upload at least one image.');
      return;
    }
    const formData = new FormData();
    formData.append('type', 'walkthrough');
    walkthroughFiles.forEach((file, i) => {
      formData.append('images', file, `image_${i}_${file.name}`);
    });
    formData.append('format', $('#walkthrough-format').value);
    formData.append('duration', $('#walkthrough-duration').value);
    formData.append('transition', $('#walkthrough-transition').value);
    formData.append('transitionDuration', $('#walkthrough-transition-duration').value);
    formData.append('music', walkthroughMusicSelect.value);
    formData.append('address', $('#walkthrough-address').value);
    formData.append('price', $('#walkthrough-price').value);
    formData.append('agent', $('#walkthrough-agent').value);
    startSingleGeneration(formData, walkthroughGenerateBtn);
  });

  async function startSingleGeneration(formData, generateBtn) {
    resetOutput();
    generateBtn.disabled = true;
    outputArea.hidden = false;
    progressContainer.hidden = false;
    progressLabel.textContent = 'Generating video...';
    progressFill.style.width = '0%';
    progressPercent.textContent = '0%';

    try {
      const res = await fetch('/api/generate', { method: 'POST', body: formData });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Server error' }));
        throw new Error(err.error || `Server returned ${res.status}`);
      }

      const data = await res.json();
      const jobId = data.jobId;

      const interval = setInterval(async () => {
        try {
          const statusRes = await fetch(`/api/status/${jobId}`);
          const statusData = await statusRes.json();
          const percent = statusData.progress || 0;
          progressFill.style.width = `${percent}%`;
          progressPercent.textContent = `${percent}%`;

          if (statusData.status === 'done') {
            clearInterval(interval);
            progressContainer.hidden = true;
            videoPlayer.src = `/api/download/${jobId}`;
            downloadBtn.href = `/api/download/${jobId}`;
            videoOutput.hidden = false;
            generateBtn.disabled = false;
          } else if (statusData.status === 'error') {
            clearInterval(interval);
            progressContainer.hidden = true;
            showError(statusData.error || 'Video generation failed.');
            generateBtn.disabled = false;
          }
        } catch (err) {
          clearInterval(interval);
          showError('Lost connection to server.');
          generateBtn.disabled = false;
        }
      }, 1000);
    } catch (err) {
      showError(err.message);
      generateBtn.disabled = false;
    }
  }

  function resetOutput() {
    progressContainer.hidden = true;
    errorMessage.hidden = true;
    videoOutput.hidden = true;
    videoPlayer.src = '';
    downloadBtn.href = '';
    const batch = $('#batch-results');
    if (batch) batch.innerHTML = '';
  }

  function showError(msg) {
    outputArea.hidden = false;
    progressContainer.hidden = true;
    errorMessage.hidden = false;
    errorMessage.textContent = msg;
  }
})();
