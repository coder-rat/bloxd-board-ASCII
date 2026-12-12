// Workspace panning, zooming, and notice board lifecycle management

const workspace = document.getElementById('workspace');
const canvasWorld = document.getElementById('canvasWorld');
const addBoardBtn = document.getElementById('addBoardBtn');
const zoomOutBtn = document.getElementById('zoomOutBtn');
const zoomResetBtn = document.getElementById('zoomResetBtn');
const zoomInBtn = document.getElementById('zoomInBtn');
const toggleGridBtn = document.getElementById('toggleGridBtn');
const emptyState = document.getElementById('emptyState');
const swatches = document.querySelectorAll('.swatch');
const statusToast = document.getElementById('statusToast');

const MIN_SIZE = 1;
const MAX_SIZE = 16;
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.5;

let boards = [];
let nextId = 1;
let zIndexCounter = 10;
let showGrid = true;
let selectedBoardId = null;
let hoveredBoardId = null;
let toastTimeout = null;

let zoomLevel = 1;
let panX = 0;
let panY = 0;

function showToast(message) {
  if (!statusToast) return;
  statusToast.textContent = message;
  statusToast.classList.remove('visible');
  void statusToast.offsetWidth;
  statusToast.classList.add('visible');
  if (toastTimeout) {
    clearTimeout(toastTimeout);
  }
  toastTimeout = setTimeout(() => {
    statusToast.classList.remove('visible');
  }, 3600);
}

function applyWorldTransform() {
  canvasWorld.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
  zoomResetBtn.textContent = `${Math.round(zoomLevel * 100)}%`;
}

function setZoomAtPoint(nextZoom, clientX = window.innerWidth / 2, clientY = window.innerHeight / 2) {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
  if (clamped === zoomLevel) return;
  const rect = workspace.getBoundingClientRect();
  const wx = (clientX - rect.left - panX) / zoomLevel;
  const wy = (clientY - rect.top - panY) / zoomLevel;
  zoomLevel = clamped;
  panX = clientX - rect.left - wx * zoomLevel;
  panY = clientY - rect.top - wy * zoomLevel;
  applyWorldTransform();
}

function getTileSize() {
  return parseInt(getComputedStyle(document.documentElement).getPropertyValue('--tile-size'), 10) || 56;
}

function updateEmptyState() {
  emptyState.style.display = boards.length === 0 ? 'block' : 'none';
}

function selectBoard(id) {
  selectedBoardId = id;
  document.querySelectorAll('.board-wrapper').forEach((el) => {
    const isMatch = Number(el.dataset.id) === id;
    el.classList.toggle('selected', isMatch);
    if (isMatch) {
      el.style.zIndex = ++zIndexCounter;
    }
  });
}

function renderBoardCanvas(board, canvasEl, badgeEl, stageEl) {
  const tileSize = getTileSize();
  const totalW = board.cols * tileSize;
  const totalH = board.rows * tileSize;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  if (stageEl) {
    stageEl.style.width = `${totalW}px`;
    stageEl.style.height = `${totalH}px`;
  }

  canvasEl.style.width = `${totalW}px`;
  canvasEl.style.height = `${totalH}px`;
  canvasEl.width = Math.round(totalW * dpr);
  canvasEl.height = Math.round(totalH * dpr);

  const ctx = canvasEl.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#C8B18E';
  ctx.fillRect(0, 0, totalW, totalH);

  const outerRim = Math.max(4, Math.round(tileSize * 0.14));
  const innerRim = Math.max(3, Math.round(tileSize * 0.11));
  const shadowH = Math.max(2, Math.round(tileSize * 0.07));

  if (board.cols === 1 && board.rows > 1) {
    const postX = Math.round(tileSize * 0.34);
    const postW = Math.round(tileSize * 0.32);
    ctx.fillStyle = '#A87932';
    ctx.fillRect(postX, 0, postW, totalH);
    ctx.fillStyle = '#8E6324';
    ctx.fillRect(postX + postW - 3, 0, 3, totalH);
  } else {
    ctx.fillStyle = '#BA893E';
    ctx.fillRect(0, 0, totalW, outerRim);
    ctx.fillStyle = '#A87932';
    ctx.fillRect(0, outerRim, totalW, innerRim);
    ctx.fillStyle = '#B39C79';
    ctx.fillRect(0, outerRim + innerRim, totalW, shadowH);

    ctx.fillStyle = '#8E6324';
    ctx.fillRect(0, totalH - outerRim, totalW, outerRim);
    ctx.fillStyle = '#A87932';
    ctx.fillRect(0, totalH - outerRim - innerRim, totalW, innerRim);

    ctx.fillStyle = '#A87932';
    ctx.fillRect(0, 0, outerRim, totalH);
    ctx.fillStyle = '#BA893E';
    ctx.fillRect(outerRim, outerRim, innerRim, totalH - outerRim * 2);

    ctx.fillStyle = '#8E6324';
    ctx.fillRect(totalW - outerRim, 0, outerRim, totalH);
    ctx.fillStyle = '#A87932';
    ctx.fillRect(totalW - outerRim - innerRim, outerRim, innerRim, totalH - outerRim * 2);
  }

  if (showGrid) {
    ctx.strokeStyle = 'rgba(92, 68, 36, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < board.cols; c++) {
      const x = c * tileSize + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, totalH);
    }
    for (let r = 1; r < board.rows; r++) {
      const y = r * tileSize + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(totalW, y);
    }
    ctx.stroke();
  }

  ctx.restore();
  badgeEl.textContent = `${board.cols}×${board.rows}`;
}

function updateTextLayerInset(textLayerEl, board) {
  const tileSize = getTileSize();
  const trimPad =
    board.cols === 1 ? Math.max(4, Math.round(tileSize * 0.14)) : Math.max(10, Math.round(tileSize * 0.27));

  textLayerEl.style.top = `${trimPad}px`;
  textLayerEl.style.left = `${trimPad}px`;
  textLayerEl.style.right = `${trimPad}px`;
  textLayerEl.style.bottom = `${trimPad}px`;

  return {
    innerW: Math.max(12, board.cols * tileSize - trimPad * 2),
    innerH: Math.max(12, board.rows * tileSize - trimPad * 2)
  };
}

function updateCharCounter(board, charCountEl, textareaEl) {
  const cap = getBoardCapacity(board.cols, board.rows).totalChars;
  const len = textareaEl.value.length;
  charCountEl.textContent = `${len}/${cap}`;
  charCountEl.classList.toggle('over-limit', len > cap);
}

const measureCanvas = document.createElement('canvas');
const measureCtx = measureCanvas.getContext('2d');

function getMonospaceWidthRatio(sampleChar = 'M') {
  measureCtx.font = '600 100px "DejaVu Sans Mono", "Consolas", "Menlo", "Courier New", monospace';
  const w = measureCtx.measureText(sampleChar.repeat(10)).width / 1000;
  return w > 0 ? w : 0.6;
}

function fitArtFontSize(textareaEl, textLayerEl, board, charCols, charRows) {
  const { innerW, innerH } = updateTextLayerInset(textLayerEl, board);
  const isEmojiMode = board.asciiMode === 'squares' || board.asciiMode === 'emojis';

  if (!board.asciiImage) {
    textareaEl.classList.remove('ascii-mode', 'emoji-mode');
    textareaEl.style.fontSize = '14px';
    textareaEl.style.lineHeight = '1.3';
    textareaEl.style.width = '100%';
    textareaEl.style.height = '100%';
    return;
  }

  textareaEl.classList.toggle('emoji-mode', isEmojiMode);
  textareaEl.classList.toggle('ascii-mode', !isEmojiMode);

  const sampleChar = isEmojiMode
    ? '⬛'
    : board.asciiMode === 'braille'
      ? '⣿'
      : board.asciiMode === 'blocks'
        ? '█'
        : 'M';
  const glyphRatio = isEmojiMode ? 1.05 : getMonospaceWidthRatio(sampleChar);
  const safeCols = Math.max(1, charCols);
  const safeRows = Math.max(1, charRows);

  const byWidth = (innerW - 2) / (safeCols * glyphRatio);
  const byHeight = (innerH - 2) / (safeRows * 1.05);
  const fontSize = Math.max(3.5, Math.min(28, Math.floor(Math.min(byWidth, byHeight) * 20) / 20));
  const lineHeightPx = Math.max(3.5, Math.floor((innerH / safeRows) * 20) / 20);
  const finalLineHeight = Math.min(lineHeightPx, fontSize * 1.12);

  const exactTextW = Math.ceil(safeCols * fontSize * glyphRatio) + 2;
  const exactTextH = Math.ceil(safeRows * finalLineHeight) + 2;

  textareaEl.style.fontSize = `${fontSize}px`;
  textareaEl.style.lineHeight = `${finalLineHeight}px`;
  textareaEl.style.width = `${Math.min(innerW, exactTextW)}px`;
  textareaEl.style.height = `${Math.min(innerH, exactTextH)}px`;
}

function applyAsciiToBoard(board, ui) {
  if (!board.asciiImage) return;
  const imgW = board.asciiImage.naturalWidth || board.asciiImage.width;
  const imgH = board.asciiImage.naturalHeight || board.asciiImage.height;
  const plan = computeGridPlan(imgW, imgH, board, board.locked);

  board.text = renderImageToText(board.asciiImage, plan.charCols, plan.charRows, {
    mode: board.asciiMode,
    invert: board.invert,
    contrastLevel: board.contrastLevel,
    dither: board.dither
  });

  ui.textarea.value = board.text;
  fitArtFontSize(ui.textarea, ui.textLayer, board, plan.charCols, plan.charRows);
  updateCharCounter(board, ui.charCount, ui.textarea);
  ui.syncAsciiButtons();
}

function applyLoadedImageElement(img, board, ui, sourceLabel = 'Image') {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  if (!imgW || !imgH) {
    showToast('Could not read image dimensions');
    return;
  }
  board.asciiImage = img;
  applyAsciiToBoard(board, ui);
  selectBoard(board.id);
  showToast(`${sourceLabel} applied to Board #${board.id} (${board.cols}×${board.rows})`);
}

function loadImageFromBlobOrFile(fileOrBlob, board, ui, sourceLabel = 'Image') {
  if (!fileOrBlob) return;
  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => applyLoadedImageElement(img, board, ui, sourceLabel);
    img.onerror = () => showToast('Failed to decode image');
    img.src = event.target.result;
  };
  reader.readAsDataURL(fileOrBlob);
}

function getTargetBoardForPaste(explicitBoard = null) {
  if (explicitBoard) return explicitBoard;
  if (selectedBoardId !== null) {
    const foundSelected = boards.find((b) => b.id === selectedBoardId);
    if (foundSelected) return foundSelected;
  }
  if (hoveredBoardId !== null) {
    const foundHovered = boards.find((b) => b.id === hoveredBoardId);
    if (foundHovered) return foundHovered;
  }
  if (boards.length > 0) return boards[boards.length - 1];
  return addBoard();
}

function handlePasteEvent(e, explicitBoard = null) {
  const clipboardData = e.clipboardData || window.clipboardData;
  if (!clipboardData) return;
  const targetBoard = getTargetBoardForPaste(explicitBoard);

  if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          e.stopPropagation();
          loadImageFromBlobOrFile(file, targetBoard, targetBoard.ui, 'Pasted image');
          return;
        }
      }
    }
  }
}

function addBoard(x = null, y = null, cols = 4, rows = 4, initialText = '', asciiImage = null) {
  const tileSize = getTileSize();
  const defaultWidth = cols * tileSize;
  const defaultHeight = rows * tileSize;

  const offsetIndex = boards.length;
  const startX =
    x !== null
      ? x
      : Math.max(24, Math.round((window.innerWidth - defaultWidth) / 2) + (offsetIndex % 5) * 28);
  const startY =
    y !== null
      ? y
      : Math.max(92, Math.round((window.innerHeight - defaultHeight) / 2) + (offsetIndex % 5) * 28);

  const board = {
    id: nextId++,
    x: startX,
    y: startY,
    cols,
    rows,
    text: initialText,
    asciiImage,
    asciiMode: 'braille',
    densityScale: 1.0,
    contrastLevel: 'norm',
    locked: false,
    invert: false,
    dither: true,
    ui: null
  };

  boards.push(board);
  updateEmptyState();

  const wrapper = document.createElement('div');
  wrapper.className = 'board-wrapper';
  wrapper.dataset.id = board.id;
  wrapper.tabIndex = 0;
  wrapper.style.left = `${board.x}px`;
  wrapper.style.top = `${board.y}px`;
  wrapper.style.zIndex = ++zIndexCounter;

  wrapper.addEventListener('pointerenter', () => {
    hoveredBoardId = board.id;
  });
  wrapper.addEventListener('pointerleave', () => {
    if (hoveredBoardId === board.id) hoveredBoardId = null;
  });
  wrapper.addEventListener('focus', () => selectBoard(board.id));

  const header = document.createElement('div');
  header.className = 'board-header';

  const badge = document.createElement('span');
  badge.className = 'board-badge';

  const charCount = document.createElement('span');
  charCount.className = 'board-char-count';

  const actions = document.createElement('div');
  actions.className = 'board-actions';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/*';
  fileInput.style.display = 'none';
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) {
      loadImageFromBlobOrFile(file, board, ui, 'Uploaded image');
      fileInput.value = '';
    }
  });

  const uploadBtn = document.createElement('button');
  uploadBtn.className = 'board-action-btn';
  uploadBtn.textContent = 'Img';
  uploadBtn.title = 'Upload image into this board';
  uploadBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  uploadBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    selectBoard(board.id);
    fileInput.click();
  });

  const lockBtn = document.createElement('button');
  lockBtn.className = 'board-action-btn lock-unlocked';
  function updateLockBtnUI() {
    if (board.locked) {
      lockBtn.textContent = 'Locked';
      lockBtn.classList.remove('lock-unlocked');
      lockBtn.classList.add('lock-locked');
    } else {
      lockBtn.textContent = 'Auto';
      lockBtn.classList.remove('lock-locked');
      lockBtn.classList.add('lock-unlocked');
    }
  }
  updateLockBtnUI();
  lockBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  lockBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    board.locked = !board.locked;
    updateLockBtnUI();
    if (board.asciiImage) applyAsciiToBoard(board, ui);
  });

  const styleBtn = document.createElement('button');
  styleBtn.className = 'board-action-btn active';
  styleBtn.style.display = 'none';
  styleBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  styleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    selectBoard(board.id);
    const idx = RENDER_MODES.findIndex((m) => m.id === board.asciiMode);
    const nextMode = RENDER_MODES[(idx + 1) % RENDER_MODES.length];
    board.asciiMode = nextMode.id;
    ui.syncAsciiButtons();
    if (board.asciiImage) applyAsciiToBoard(board, ui);
    if (board.asciiMode === 'squares' || board.asciiMode === 'emojis') {
      showToast(INACCURACY_POPUP_TEXT);
    }
  });

  const densityBtn = document.createElement('button');
  densityBtn.className = 'board-action-btn';
  densityBtn.style.display = 'none';
  densityBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  densityBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const idx = DENSITY_SCALES.indexOf(board.densityScale);
    board.densityScale = DENSITY_SCALES[(idx + 1) % DENSITY_SCALES.length];
    ui.syncAsciiButtons();
    if (board.asciiImage) applyAsciiToBoard(board, ui);
  });

  const contrastBtn = document.createElement('button');
  contrastBtn.className = 'board-action-btn';
  contrastBtn.style.display = 'none';
  contrastBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  contrastBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const idx = CONTRAST_LEVELS.indexOf(board.contrastLevel);
    board.contrastLevel = CONTRAST_LEVELS[(idx + 1) % CONTRAST_LEVELS.length];
    ui.syncAsciiButtons();
    if (board.asciiImage) applyAsciiToBoard(board, ui);
  });

  const ditherBtn = document.createElement('button');
  ditherBtn.className = 'board-action-btn active';
  ditherBtn.textContent = 'Dith';
  ditherBtn.style.display = 'none';
  ditherBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  ditherBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    board.dither = !board.dither;
    ui.syncAsciiButtons();
    if (board.asciiImage) applyAsciiToBoard(board, ui);
  });

  const invertBtn = document.createElement('button');
  invertBtn.className = 'board-action-btn';
  invertBtn.textContent = 'Inv';
  invertBtn.style.display = 'none';
  invertBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  invertBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    board.invert = !board.invert;
    ui.syncAsciiButtons();
    if (board.asciiImage) applyAsciiToBoard(board, ui);
  });

  const copyBtn = document.createElement('button');
  copyBtn.className = 'board-action-btn';
  copyBtn.textContent = 'Copy';
  copyBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  copyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    textarea.select();
    document.execCommand('copy');
    window.getSelection()?.removeAllRanges();
    copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyBtn.textContent = 'Copy';
    }, 1200);
  });

  const delBtn = document.createElement('button');
  delBtn.className = 'board-delete';
  delBtn.title = 'Remove board';
  delBtn.innerHTML = '×';
  delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  delBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    boards = boards.filter((b) => b.id !== board.id);
    wrapper.remove();
    updateEmptyState();
  });

  actions.append(fileInput, uploadBtn, lockBtn, styleBtn, densityBtn, contrastBtn, ditherBtn, invertBtn, copyBtn, delBtn);
  header.append(badge, charCount, actions);

  const stage = document.createElement('div');
  stage.className = 'board-stage';

  const dropOverlay = document.createElement('div');
  dropOverlay.className = 'board-drop-overlay';
  dropOverlay.innerHTML = '<strong>Drop Image Here</strong><span>Converts image to board art</span>';

  const canvas = document.createElement('canvas');
  canvas.className = 'board-canvas';

  const textLayer = document.createElement('div');
  textLayer.className = 'board-text-layer';

  const textarea = document.createElement('textarea');
  textarea.className = 'board-textarea';
  textarea.placeholder = 'Type or drop/paste image...';
  textarea.value = board.text;
  textarea.spellcheck = false;

  textarea.addEventListener('input', () => {
    const maxChars = getBoardCapacity(board.cols, board.rows).totalChars;
    if (textarea.value.length > maxChars) {
      textarea.value = textarea.value.slice(0, maxChars);
    }
    board.text = textarea.value;
    updateCharCounter(board, charCount, textarea);
  });

  textarea.addEventListener('focus', () => selectBoard(board.id));
  textLayer.appendChild(textarea);

  const ui = {
    wrapper,
    stage,
    canvas,
    textLayer,
    badge,
    charCount,
    textarea,
    updateLockBtnUI,
    syncAsciiButtons() {
      const hasImg = Boolean(board.asciiImage);
      styleBtn.style.display = hasImg ? 'inline-flex' : 'none';
      densityBtn.style.display = hasImg ? 'inline-flex' : 'none';
      contrastBtn.style.display = hasImg ? 'inline-flex' : 'none';
      ditherBtn.style.display = hasImg ? 'inline-flex' : 'none';
      invertBtn.style.display = hasImg ? 'inline-flex' : 'none';

      if (hasImg) {
        const modeObj = RENDER_MODES.find((m) => m.id === board.asciiMode) || RENDER_MODES[0];
        styleBtn.textContent = modeObj.label;
        styleBtn.title = modeObj.title;
        densityBtn.textContent = `Den: ${DENSITY_LABELS[board.densityScale] || 'High'}`;
        contrastBtn.textContent = `Con: ${CONTRAST_LABELS[board.contrastLevel] || 'Norm'}`;
        ditherBtn.classList.toggle('active', Boolean(board.dither));
        invertBtn.classList.toggle('active', Boolean(board.invert));
      }
    }
  };
  board.ui = ui;

  stage.addEventListener('dragenter', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      e.stopPropagation();
      stage.classList.add('drag-over');
    }
  });

  stage.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      e.stopPropagation();
      stage.classList.add('drag-over');
    }
  });

  stage.addEventListener('dragleave', (e) => {
    if (!stage.contains(e.relatedTarget)) {
      stage.classList.remove('drag-over');
    }
  });

  stage.addEventListener('drop', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      e.stopPropagation();
      stage.classList.remove('drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith('image/')) {
        loadImageFromBlobOrFile(file, board, ui, 'Dropped image');
      }
    }
  });

  function onManualBoardResize() {
    if (!board.locked) {
      board.locked = true;
      updateLockBtnUI();
    }
    renderBoardCanvas(board, canvas, badge, stage);
    if (board.asciiImage) {
      applyAsciiToBoard(board, ui);
    } else {
      updateTextLayerInset(textLayer, board);
      updateCharCounter(board, charCount, textarea);
    }
  }

  const rightHandle = document.createElement('div');
  rightHandle.className = 'resize-handle handle-right';

  const incWBtn = document.createElement('button');
  incWBtn.className = 'mini-step-btn';
  incWBtn.textContent = '+';
  incWBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  incWBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (board.cols < MAX_SIZE) {
      board.cols++;
      onManualBoardResize();
    }
  });

  const decWBtn = document.createElement('button');
  decWBtn.className = 'mini-step-btn';
  decWBtn.textContent = '−';
  decWBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  decWBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (board.cols > MIN_SIZE) {
      board.cols--;
      onManualBoardResize();
    }
  });

  rightHandle.append(incWBtn, decWBtn);

  const bottomHandle = document.createElement('div');
  bottomHandle.className = 'resize-handle handle-bottom';

  const decHBtn = document.createElement('button');
  decHBtn.className = 'mini-step-btn';
  decHBtn.textContent = '−';
  decHBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  decHBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (board.rows > MIN_SIZE) {
      board.rows--;
      onManualBoardResize();
    }
  });

  const incHBtn = document.createElement('button');
  incHBtn.className = 'mini-step-btn';
  incHBtn.textContent = '+';
  incHBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  incHBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (board.rows < MAX_SIZE) {
      board.rows++;
      onManualBoardResize();
    }
  });

  bottomHandle.append(decHBtn, incHBtn);

  const cornerHandle = document.createElement('div');
  cornerHandle.className = 'resize-handle handle-corner';
  cornerHandle.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>`;

  function attachResizeDrag(handleEl, resizeX, resizeY) {
    handleEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.mini-step-btn')) return;
      e.preventDefault();
      e.stopPropagation();
      selectBoard(board.id);
      wrapper.classList.add('resizing');

      const startX = e.clientX;
      const startY = e.clientY;
      const startCols = board.cols;
      const startRows = board.rows;
      const stepPx = getTileSize() * zoomLevel;

      function onPointerMove(moveEvent) {
        let changed = false;
        if (resizeX) {
          const deltaCols = Math.round((moveEvent.clientX - startX) / stepPx);
          const nextCols = Math.min(MAX_SIZE, Math.max(MIN_SIZE, startCols + deltaCols));
          if (nextCols !== board.cols) {
            board.cols = nextCols;
            changed = true;
          }
        }
        if (resizeY) {
          const deltaRows = Math.round((moveEvent.clientY - startY) / stepPx);
          const nextRows = Math.min(MAX_SIZE, Math.max(MIN_SIZE, startRows + deltaRows));
          if (nextRows !== board.rows) {
            board.rows = nextRows;
            changed = true;
          }
        }
        if (changed) onManualBoardResize();
      }

      function onPointerUp() {
        wrapper.classList.remove('resizing');
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
      }

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    });
  }

  attachResizeDrag(rightHandle, true, false);
  attachResizeDrag(bottomHandle, false, true);
  attachResizeDrag(cornerHandle, true, true);

  header.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.board-delete') || e.target.closest('.board-action-btn')) return;
    e.preventDefault();
    e.stopPropagation();
    selectBoard(board.id);
    wrapper.classList.add('dragging');

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = board.x;
    const origY = board.y;

    function onMove(moveEvent) {
      board.x = origX + (moveEvent.clientX - startX) / zoomLevel;
      board.y = origY + (moveEvent.clientY - startY) / zoomLevel;
      wrapper.style.left = `${board.x}px`;
      wrapper.style.top = `${board.y}px`;
    }

    function onUp() {
      wrapper.classList.remove('dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  wrapper.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    selectBoard(board.id);
  });

  stage.append(canvas, textLayer, dropOverlay, rightHandle, bottomHandle, cornerHandle);
  wrapper.append(header, stage);
  canvasWorld.appendChild(wrapper);

  renderBoardCanvas(board, canvas, badge, stage);
  updateTextLayerInset(textLayer, board);
  if (board.asciiImage) {
    applyAsciiToBoard(board, ui);
  } else {
    updateCharCounter(board, charCount, textarea);
    ui.syncAsciiButtons();
  }
  selectBoard(board.id);
  return board;
}

// Pan workspace by dragging empty land
workspace.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (e.target.closest('.board-wrapper') || e.target.closest('.top-bar')) return;

  const startX = e.clientX;
  const startY = e.clientY;
  const origPanX = panX;
  const origPanY = panY;
  let moved = false;

  workspace.classList.add('panning');

  function onPanMove(moveEvent) {
    const dx = moveEvent.clientX - startX;
    const dy = moveEvent.clientY - startY;
    if (Math.hypot(dx, dy) > 4) moved = true;
    panX = origPanX + dx;
    panY = origPanY + dy;
    applyWorldTransform();
  }

  function onPanUp() {
    workspace.classList.remove('panning');
    window.removeEventListener('pointermove', onPanMove);
    window.removeEventListener('pointerup', onPanUp);
    if (!moved) {
      selectedBoardId = null;
      document.querySelectorAll('.board-wrapper').forEach((el) => el.classList.remove('selected'));
    }
  }

  window.addEventListener('pointermove', onPanMove);
  window.addEventListener('pointerup', onPanUp);
});

// Zoom with scroll wheel or toolbar buttons
workspace.addEventListener(
  'wheel',
  (e) => {
    const insideTextarea = e.target.closest('.board-textarea');
    if (insideTextarea) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoomAtPoint(zoomLevel * factor, e.clientX, e.clientY);
  },
  { passive: false }
);

zoomInBtn.addEventListener('click', () => setZoomAtPoint(zoomLevel * 1.18));
zoomOutBtn.addEventListener('click', () => setZoomAtPoint(zoomLevel / 1.18));
zoomResetBtn.addEventListener('click', () => {
  zoomLevel = 1;
  panX = 0;
  panY = 0;
  applyWorldTransform();
});

window.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
});

window.addEventListener('drop', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      const targetBoard = getTargetBoardForPaste();
      loadImageFromBlobOrFile(file, targetBoard, targetBoard.ui, 'Dropped image');
    }
  }
});

window.addEventListener('paste', (e) => handlePasteEvent(e, null), true);

addBoardBtn.addEventListener('click', () => addBoard());

toggleGridBtn.addEventListener('click', () => {
  showGrid = !showGrid;
  toggleGridBtn.classList.toggle('active', showGrid);
  boards.forEach((board) => {
    if (board.ui) {
      renderBoardCanvas(board, board.ui.canvas, board.ui.badge, board.ui.stage);
    }
  });
});

swatches.forEach((swatch) => {
  swatch.addEventListener('click', () => {
    swatches.forEach((s) => s.classList.remove('active'));
    swatch.classList.add('active');
    document.documentElement.style.setProperty('--bg-canvas', swatch.dataset.bg);
  });
});

applyWorldTransform();
addBoard(null, null, 4, 4, 'DROP OR PASTE\nIMAGE HERE!');
