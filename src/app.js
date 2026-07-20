const slideList = document.querySelector('#slideList');
const stage = document.querySelector('#stage');
const slideMeta = document.querySelector('#slideMeta');
const slideTitle = document.querySelector('#slideTitle');
const viewModeBtn = document.querySelector('#viewModeBtn');
const editModeBtn = document.querySelector('#editModeBtn');
const prevBtn = document.querySelector('#prevBtn');
const nextBtn = document.querySelector('#nextBtn');
const fitBtn = document.querySelector('#fitBtn');
const actualBtn = document.querySelector('#actualBtn');
const exportPdfBtn = document.querySelector('#exportPdfBtn');
const stageWrap = document.querySelector('.stage-wrap');
const workspaceBody = document.querySelector('#workspaceBody');
const editorPanel = document.querySelector('#editorPanel');
const editorTargetLabel = document.querySelector('#editorTargetLabel');
const selectionModeInput = document.querySelector('#selectionModeInput');
const stylePresetInput = document.querySelector('#stylePresetInput');
const stylePresetStatus = document.querySelector('#stylePresetStatus');
const textContentInput = document.querySelector('#textContentInput');
const inlineBoldBtn = document.querySelector('#inlineBoldBtn');
const fontSizeInput = document.querySelector('#fontSizeInput');
const fontWeightInput = document.querySelector('#fontWeightInput');
const colorInput = document.querySelector('#colorInput');
const textAlignInput = document.querySelector('#textAlignInput');
const lineHeightInput = document.querySelector('#lineHeightInput');
const letterSpacingInput = document.querySelector('#letterSpacingInput');
const boxWidthInput = document.querySelector('#boxWidthInput');
const boxHeightInput = document.querySelector('#boxHeightInput');
const marginTopInput = document.querySelector('#marginTopInput');
const marginLeftInput = document.querySelector('#marginLeftInput');
const paddingInput = document.querySelector('#paddingInput');
const borderRadiusInput = document.querySelector('#borderRadiusInput');
const saveEditBtn = document.querySelector('#saveEditBtn');
const resetSelectionBtn = document.querySelector('#resetSelectionBtn');
const IS_LOCAL_HOST = ['localhost', '127.0.0.1'].includes(location.hostname);
const IS_DEPLOYED_STATIC = !IS_LOCAL_HOST || new URLSearchParams(location.search).get('viewer') === '1';

let slides = [];
let activeIndex = 0;
let viewMode = IS_DEPLOYED_STATIC ? 'scroll' : 'hold';
let scaleMode = 'fit';
let stageScale = 1;
let editMode = false;
let selectionMode = 'text';
let selectedElement = null;
let selectedSlideIndex = null;
let dirtySlideIndex = null;
let isApplyingControls = false;
let isApplyingInlineBold = false;
let activeDrag = null;
let suppressNextStageClick = false;
let imagePreviewTriggerEl = null;
let imagePreviewModalEl = null;
let imagePreviewSlot = null;
let imagePreviewTriggerTimer = null;
let imagePreviewPointer = null;
let overviewHoverCard = null;
let projectSummaryHoverCard = null;
const slideHtml = new Map();
const undoStack = [];
const MIN_SCALE = 0.15;
const MAX_SCALE = 2.5;
const MAX_UNDO_STEPS = 80;
const ZOOM_SPEED = 0.0014;
const TEXT_SELECTOR = 'h1, h2, h3, h4, h5, h6, p, span, li, blockquote, strong, em, div';
const BLOCK_SELECTOR = '.card, .row, image-slot, img, svg, figure, h1, h2, h3, h4, h5, h6, p, li, blockquote, div, span';
const TYPE_PRESETS = ['ttl', 'lead', 't-lead', 't-strong', 't-body', 't-caption', 't-micro', 't-bullet', 'num', 'kick', 'tag'];

window.__deckPrintReady = false;

init();

async function init() {
  document.body.classList.toggle('viewer-mode', IS_DEPLOYED_STATIC);
  slides = await fetchJson('/src/slides-manifest.json');
  syncEditorVisibility();
  renderList();
  bindEvents();
  if (isPrintRoute()) {
    await renderPrintRoute();
    return;
  }
  await goTo(readIndexFromHash());
}

function bindEvents() {
  window.addEventListener('hashchange', () => goTo(readIndexFromHash()));
  window.addEventListener('resize', applyScale);
  window.addEventListener('blur', hideImagePreviewTrigger);
  window.addEventListener('scroll', hideImagePreviewTrigger, true);
  window.addEventListener('wheel', hideImagePreviewTrigger, { capture: true, passive: true });
  window.addEventListener('mouseout', handleWindowMouseOut);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('keydown', handleKeys);
  stageWrap.addEventListener('scroll', handleStageWrapScroll, { passive: true });
  stageWrap.addEventListener('wheel', handleWheelZoom, { passive: false });
  stage.addEventListener('pointermove', handleImagePreviewMove);
  stage.addEventListener('pointerleave', hideImagePreviewTrigger);
  stage.addEventListener('pointermove', handleOverviewProjectHover);
  stage.addEventListener('pointerleave', clearOverviewProjectHover);
  stage.addEventListener('pointermove', handleProjectSummaryHover);
  stage.addEventListener('pointerleave', clearProjectSummaryHover);
  stage.addEventListener('pointermove', handleCoverParallax);
  stage.addEventListener('pointerleave', resetCoverParallax);
  stage.addEventListener('mousemove', handleImagePreviewMove);
  stage.addEventListener('mouseleave', hideImagePreviewTrigger);
  stage.addEventListener('mouseleave', clearOverviewProjectHover);
  stage.addEventListener('mouseleave', clearProjectSummaryHover);
  stage.addEventListener('mouseleave', resetCoverParallax);
  stage.addEventListener('pointerdown', handleStagePointerDown);
  stage.addEventListener('click', handleImagePreviewClick);
  stage.addEventListener('click', handleOverviewProjectClick);
  stage.addEventListener('click', handleStageClick);
  stage.addEventListener('keydown', handleOverviewProjectKeydown);

  viewModeBtn.addEventListener('click', toggleViewMode);
  if (IS_DEPLOYED_STATIC) {
    editModeBtn.hidden = true;
    editModeBtn.title = '배포판에서는 보기와 PDF 내보내기만 지원합니다';
  } else {
    editModeBtn.addEventListener('click', toggleEditMode);
  }
  prevBtn.addEventListener('click', () => goTo(activeIndex - 1));
  nextBtn.addEventListener('click', () => goTo(activeIndex + 1));
  fitBtn.addEventListener('click', () => {
    scaleMode = 'fit';
    setScale(getFitScale(), { preserveCenter: true });
  });
  actualBtn.addEventListener('click', () => {
    scaleMode = 'manual';
    setScale(1, { preserveCenter: true });
  });
  exportPdfBtn.addEventListener('click', exportToPdf);

  textContentInput.addEventListener('input', () => {
    if (!selectedElement || isApplyingControls) return;
    pushUndoSnapshot();
    syncEditorInputToSelection();
    markDirty();
  });
  textContentInput.addEventListener('keydown', (event) => {
    if (!isBoldShortcut(event)) return;
    event.preventDefault();
    event.stopPropagation();
    toggleEditorInlineBold();
  });
  textContentInput.addEventListener('beforeinput', (event) => {
    if (event.inputType !== 'formatBold') return;
    if (isApplyingInlineBold) return;
    event.preventDefault();
  });
  textContentInput.addEventListener('paste', handleRichTextPaste);
  inlineBoldBtn.addEventListener('mousedown', (event) => event.preventDefault());
  inlineBoldBtn.addEventListener('click', () => toggleEditorInlineBold());
  selectionModeInput.addEventListener('change', () => {
    selectionMode = selectionModeInput.value;
    clearSelection();
  });
  stylePresetInput.addEventListener('change', () => applyStylePreset(stylePresetInput.value));
  fontSizeInput.addEventListener('input', () => updateSelectedStyle('fontSize', fontSizeInput.value, 'px'));
  fontWeightInput.addEventListener('input', () => updateSelectedStyle('fontWeight', fontWeightInput.value));
  fontWeightInput.addEventListener('change', () => updateSelectedStyle('fontWeight', fontWeightInput.value));
  colorInput.addEventListener('input', () => updateSelectedStyle('color', colorInput.value));
  textAlignInput.addEventListener('change', () => updateSelectedStyle('textAlign', textAlignInput.value));
  lineHeightInput.addEventListener('input', () => updateSelectedStyle('lineHeight', lineHeightInput.value));
  letterSpacingInput.addEventListener('input', () => updateSelectedStyle('letterSpacing', letterSpacingInput.value, 'em'));
  boxWidthInput.addEventListener('input', () => updateSelectedStyle('width', boxWidthInput.value, 'px'));
  boxHeightInput.addEventListener('input', () => updateSelectedStyle('height', boxHeightInput.value, 'px'));
  marginTopInput.addEventListener('input', () => updateSelectedStyle('marginTop', marginTopInput.value, 'px'));
  marginLeftInput.addEventListener('input', () => updateSelectedStyle('marginLeft', marginLeftInput.value, 'px'));
  paddingInput.addEventListener('input', () => updateSelectedStyle('padding', paddingInput.value, 'px'));
  borderRadiusInput.addEventListener('input', () => updateSelectedStyle('borderRadius', borderRadiusInput.value, 'px'));
  saveEditBtn.addEventListener('click', saveSelectedSlide);
  resetSelectionBtn.addEventListener('click', clearSelection);
  syncViewModeControl();
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.json();
}

function renderList() {
  slideList.innerHTML = slides.map((slide, index) => `
    <button class="slide-tab" type="button" data-index="${index}">
      <span class="slide-index">${slide.id}</span>
      <span class="slide-label">${escapeHtml(slide.label)}</span>
    </button>
  `).join('');

  slideList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-index]');
    if (!button) return;
    goTo(Number(button.dataset.index));
  });
}

async function goTo(index) {
  if (!slides.length) return;
  hideImagePreviewTrigger();
  closeImagePreviewModal();
  clearOverviewProjectHover();
  clearProjectSummaryHover();
  activeIndex = Math.max(0, Math.min(slides.length - 1, index));
  clearSelection();

  if (viewMode === 'scroll') {
    await renderScrollSlides();
    requestAnimationFrame(() => scrollToSlide(activeIndex));
  } else {
    await renderHoldSlide(activeIndex);
  }

  updateActiveSlide();
  applyScale();
}

async function getSlideHtml(index) {
  if (slideHtml.has(index)) return slideHtml.get(index);
  const response = await fetch(`/${slides[index].file}`);
  if (!response.ok) throw new Error(`Could not load ${slides[index].file}`);
  const html = await response.text();
  slideHtml.set(index, html);
  return html;
}

async function renderHoldSlide(index) {
  stage.className = `stage hold-mode${editMode ? ' edit-mode' : ''}`;
  stage.innerHTML = slideFrame(await getSlideHtml(index), index);
  const frame = stage.querySelector('.slide-frame');
  prepareHoldReveal(frame);
  prepareArrowAnimations(frame);
  prepareMetricCountUp(frame);
  requestAnimationFrame(() => frame?.classList.add('is-entering'));
}

async function renderScrollSlides() {
  stage.className = `stage scroll-mode${editMode ? ' edit-mode' : ''}`;
  const frames = await Promise.all(slides.map(async (_, index) => slideFrame(await getSlideHtml(index), index)));
  stage.innerHTML = frames.join('');
}

async function exportToPdf() {
  exportPdfBtn.disabled = true;
  exportPdfBtn.textContent = 'Preparing';
  captureVisibleSlideHtml();

  const printOverrides = {};
  if (dirtySlideIndex != null && slideHtml.has(dirtySlideIndex)) {
    printOverrides[dirtySlideIndex] = slideHtml.get(dirtySlideIndex);
  }

  try {
    sessionStorage.setItem('__deckPrintOverrides', JSON.stringify(printOverrides));
  } catch (error) {
    console.warn('Could not store print overrides', error);
  }

  const printUrl = new URL(location.pathname, location.origin);
  printUrl.searchParams.set('print', '1');
  const printWindow = window.open(printUrl.href, '_blank');
  if (!printWindow) {
    exportPdfBtn.textContent = 'Popup blocked';
    setTimeout(() => {
      exportPdfBtn.disabled = false;
      exportPdfBtn.textContent = 'PDF';
    }, 1600);
    return;
  }

  exportPdfBtn.textContent = 'Print window';
  setTimeout(() => {
    exportPdfBtn.disabled = false;
    exportPdfBtn.textContent = 'PDF';
  }, 1400);
}

async function renderPrintRoute() {
  window.__deckPrintReady = false;
  clearSelection();
  document.body.classList.add('print-export');
  viewMode = 'scroll';
  scaleMode = 'manual';
  activeIndex = 0;
  applyPrintOverrides();
  await renderScrollSlides();
  setScale(1);
  await waitForPrintAssets();
  updateActiveSlide();
  window.__deckPrintReady = true;
  await nextFrame();
  await nextFrame();
  document.title = 'Portfolio Deck PDF Export';
  window.focus();
  window.print();
}

function isPrintRoute() {
  return new URLSearchParams(location.search).get('print') === '1';
}

function captureVisibleSlideHtml() {
  if (dirtySlideIndex == null) return;
  const frame = stage.querySelector(`.slide-frame[data-index="${dirtySlideIndex}"]`);
  const section = frame?.querySelector('.s');
  if (section) slideHtml.set(dirtySlideIndex, getCleanSlideHtml(section));
}

function applyPrintOverrides() {
  let overrides = {};
  try {
    overrides = JSON.parse(sessionStorage.getItem('__deckPrintOverrides') || '{}');
    sessionStorage.removeItem('__deckPrintOverrides');
  } catch (error) {
    console.warn('Could not read print overrides', error);
  }

  Object.entries(overrides).forEach(([index, html]) => {
    const slideIndex = Number(index);
    if (Number.isInteger(slideIndex) && typeof html === 'string') {
      slideHtml.set(slideIndex, html);
    }
  });
}

async function waitForPrintAssets() {
  if (customElements?.whenDefined) {
    await customElements.whenDefined('image-slot').catch(() => {});
  }

  await nextFrame();
  await nextFrame();
  await waitForSlotState();

  const images = [
    ...stage.querySelectorAll('img'),
    ...[...stage.querySelectorAll('image-slot')]
      .flatMap((slot) => slot.shadowRoot ? [...slot.shadowRoot.querySelectorAll('img')] : []),
  ];

  await Promise.all(images.map((image) => {
    if (image.complete) return Promise.resolve();
    return new Promise((resolve) => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }));

  if (document.fonts?.ready) await document.fonts.ready;
}

async function waitForSlotState() {
  const slots = [...stage.querySelectorAll('image-slot')];
  if (!slots.length) return;

  await Promise.all(slots.map((slot) => new Promise((resolve) => {
    const settle = () => resolve();
    setTimeout(settle, 2000);
    slot.updateComplete?.then(settle).catch(settle);
    if (slot.shadowRoot?.querySelector('img')) settle();
  })));
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function slideFrame(html, index) {
  return `<div class="slide-frame" data-index="${index}">${html}</div>`;
}

function prepareHoldReveal(frame) {
  if (!frame || isPrintRoute()) return;
  const section = frame.querySelector('.s');
  const title = findSlideTitle(section);
  if (!section || !title) return;

  section.querySelectorAll('.reveal-item').forEach((item) => {
    item.classList.remove('reveal-item');
    item.style.removeProperty('--reveal-delay');
  });

  const summary = findSummaryBulletGroup(section, title);
  const titleCompanions = findTitleCompanions(section, title);
  const projectSummaryCards = findProjectSummaryCards(section);
  const customRevealSteps = findCustomRevealSteps(section, title, summary);
  const revealSteps = customRevealSteps || [[title, ...titleCompanions]];

  if (customRevealSteps) {
    // Custom slide steps are intentionally authored as whole beats.
  } else if (projectSummaryCards.length) {
    projectSummaryCards.forEach((card) => revealSteps.push([card]));
  } else if (summary.rows.length) {
    revealSteps.push(summary.rows.slice(0, 2));
    revealSteps.push(findBodyContentAfter(section, summary.container));
  } else {
    const columns = findPrimaryContentColumns(section, title, titleCompanions);
    revealSteps.push(columns.left);
    revealSteps.push(columns.right);
  }

  let stepIndex = 0;
  revealSteps.forEach((items) => {
    const visibleItems = items.filter(Boolean);
    if (!visibleItems.length) return;
    const isSummaryBulletStep = summary.rows.length && stepIndex === 1;
    const itemOffset = customRevealSteps || isSummaryBulletStep ? 0 : null;
    visibleItems.forEach((item, itemIndex) => markRevealItem(item, stepIndex, itemOffset ?? itemIndex));
    stepIndex += 1;
  });
}

function findSlideTitle(section) {
  if (!section) return null;
  const explicitTitle = section.querySelector('.ttl, h1, h2');
  if (explicitTitle) return explicitTitle;
  return [...section.children].find((child) => child.textContent.trim()) || null;
}

function findTitleCompanions(section, title) {
  const children = [...section.children];
  const titleIndex = children.indexOf(title);
  return children
    .slice(Math.max(0, titleIndex + 1))
    .filter((child) => child.matches('.lead'));
}

function findSummaryBulletGroup(section, title) {
  const children = [...section.children];
  const titleIndex = children.indexOf(title);
  const afterTitle = children.slice(Math.max(0, titleIndex + 1));

  for (const child of afterTitle) {
    const candidates = [child, ...child.children];
    for (const candidate of candidates) {
      const rows = [...candidate.children].filter(isBulletRow);
      if (rows.length >= 1 && rows.length <= 3 && rows.every(isBulletRow)) {
        return { container: candidate, rows };
      }
    }
  }

  return { container: null, rows: [] };
}

function findProjectSummaryCards(section) {
  return [...section.querySelectorAll('.project-summary-card')];
}

function findCustomRevealSteps(section, title, summary) {
  const label = section.dataset.label || '';
  const children = [...section.children];
  const titleIndex = children.indexOf(title);
  const afterTitle = children.slice(Math.max(0, titleIndex + 1));
  const summaryRows = summary.rows.slice(0, 2);
  const steps = [[title]];
  const addSummary = () => {
    if (summaryRows.length) steps.push(summaryRows);
  };
  const contentAfterSummary = () => findBodyContentAfter(section, summary.container);

  if (label.startsWith('2-10')) {
    const intro = afterTitle.find((child) => child.textContent.trim() && !child.matches('.reveal-item'));
    const main = afterTitle.find((child) => getMeaningfulChildren(child).length >= 3);
    if (intro) steps[0].push(intro);
    getMeaningfulChildren(main).forEach((column) => steps.push([column]));
    return steps;
  }

  if (label.startsWith('2-7')) {
    addSummary();
    const mainGrid = contentAfterSummary()[0];
    const [leftSystem, effects] = getMeaningfulChildren(mainGrid);
    const [headerGrid, bodyGrid] = getMeaningfulChildren(leftSystem);
    const headers = getMeaningfulChildren(headerGrid);
    const areas = getMeaningfulChildren(bodyGrid);
    steps.push([headers[0], areas[0]]);
    steps.push([areas[1]]);
    steps.push([headers[1], areas[2]]);
    steps.push([effects]);
    return steps;
  }

  if (label.startsWith('2-6') || label.startsWith('1-8')) {
    addSummary();
    const main = contentAfterSummary()[0];
    const columns = findRevealColumnChildren(main);
    columns.forEach((column) => steps.push([column]));
    return steps;
  }

  if (label.startsWith('2-4')) {
    addSummary();
    const main = contentAfterSummary()[0];
    const [topGrid, bottomCard] = getMeaningfulChildren(main);
    getMeaningfulChildren(topGrid).forEach((card) => steps.push([card]));
    steps.push([bottomCard]);
    return steps;
  }

  if (label.startsWith('2-5')) {
    const main = afterTitle.find((child) => getMeaningfulChildren(child).length === 2);
    const [leftColumn, rightColumn] = getMeaningfulChildren(main);
    steps.push([leftColumn]);
    steps.push([rightColumn]);
    return steps;
  }

  if (label.startsWith('2-2')) {
    addSummary();
    const main = contentAfterSummary()[0];
    const [funnel, details] = getMeaningfulChildren(main);
    const detailGrid = details?.querySelector('[data-role="acquisition-title"]')?.parentElement;
    const detailLabels = details ? [...details.querySelectorAll('.pill-sm')] : [];
    const detailItems = detailGrid ? [...detailGrid.children].slice(0, 9) : [];
    const connectionTags = [
      details?.querySelector('[data-role="project-1-tag"]'),
      details?.querySelector('[data-role="project-2-tag"]'),
    ].filter(Boolean);
    steps.push([funnel]);
    steps.push([...detailLabels, ...detailItems]);
    steps.push(connectionTags);
    return steps;
  }

  if (label.startsWith('1-10')) {
    const note = afterTitle.find((child) => child.matches('.card'));
    const grid = afterTitle.find((child) => getMeaningfulChildren(child).length === 2);
    if (note) steps.push([note]);
    getMeaningfulChildren(grid).forEach((column) => steps.push([column]));
    return steps;
  }

  if (label.startsWith('1-4')) {
    addSummary();
    const main = contentAfterSummary()[0];
    getMeaningfulChildren(main).forEach((row) => steps.push([row]));
    return steps;
  }

  if (label.startsWith('0-2')) {
    addSummary();
    const main = contentAfterSummary()[0];
    const [introCard, timeline] = getMeaningfulChildren(main);
    if (introCard) steps.push([introCard]);
    const timelineRail = timeline?.children[0];
    const timelineDots = timeline?.children[1]?.querySelectorAll('span') || [];
    const timelineCards = timeline?.querySelectorAll('.card') || [];
    [...timelineCards].forEach((card, index) => {
      const timelineItems = [timelineDots[index], card];
      if (index === 0) {
        timelineRail?.classList.add('timeline-rail-reveal');
        timelineItems.unshift(timelineRail);
      }
      steps.push(timelineItems);
    });
    return steps;
  }

  return null;
}

function isBulletRow(row) {
  return row.classList.contains('row') || Boolean(row.querySelector(':scope > .b, :scope > .t-bullet'));
}

function findBodyContentAfter(section, anchor) {
  if (anchor && anchor.parentElement && anchor.parentElement !== section) {
    const siblings = [...anchor.parentElement.children];
    return siblings
      .slice(Math.max(0, siblings.indexOf(anchor) + 1))
      .filter((child) => !child.matches('.ttl') && !child.matches('.reveal-item'));
  }

  const children = [...section.children];
  const startIndex = anchor ? children.indexOf(anchor) + 1 : 0;
  return children
    .slice(Math.max(0, startIndex))
    .filter((child) => !child.matches('.ttl') && !child.matches('.reveal-item'));
}

function findPrimaryContentColumns(section, title, excluded = []) {
  const excludedItems = new Set(excluded);
  const children = [...section.children];
  const titleIndex = children.indexOf(title);
  const content = children
    .slice(Math.max(0, titleIndex + 1))
    .filter((child) => !excludedItems.has(child))
    .filter((child) => child.textContent.trim() || child.querySelector('image-slot, img, svg'));

  if (content.length >= 2) {
    return {
      left: content.slice(0, 1),
      right: content.slice(1),
    };
  }

  const primary = content[0];
  const directChildren = findRevealColumnChildren(primary);

  if (directChildren.length >= 2) {
    return {
      left: [directChildren[0]],
      right: directChildren.slice(1),
    };
  }

  return {
    left: content.slice(0, 1),
    right: content.slice(1),
  };
}

function findRevealColumnChildren(container) {
  let current = container;
  let directChildren = getMeaningfulChildren(current);

  while (directChildren.length === 1) {
    current = directChildren[0];
    directChildren = getMeaningfulChildren(current);
  }

  return directChildren;
}

function getMeaningfulChildren(container) {
  if (!container) return [];
  return [...container.children].filter((child) => child.textContent.trim() || child.querySelector('image-slot, img, svg'));
}

function markRevealItem(item, stepIndex, itemIndex) {
  item.classList.add('reveal-item');
  item.style.setProperty('--reveal-delay', `${160 + stepIndex * 320 + itemIndex * 90}ms`);
}

function prepareArrowAnimations(frame) {
  if (!frame || isPrintRoute()) return;
  const section = frame.querySelector('.s');
  const isJourneySlide = section?.dataset.label?.startsWith('1-4');
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  frame.querySelectorAll('.arrow-draw-line, .arrow-marker-line, .arrow-head-reveal, .text-arrow-reveal, .journey-arrow-reveal, .journey-progress-line, .journey-progress-head').forEach((element) => {
    if (element.classList.contains('arrow-marker-line') && element.dataset.originalMarkerEnd) {
      element.setAttribute('marker-end', element.dataset.originalMarkerEnd);
      delete element.dataset.originalMarkerEnd;
    }
    element.classList.remove('arrow-draw-line');
    element.classList.remove('arrow-marker-line');
    element.classList.remove('arrow-head-reveal');
    element.classList.remove('text-arrow-reveal');
    element.classList.remove('journey-arrow-reveal');
    element.classList.remove('journey-progress-line');
    element.classList.remove('journey-progress-head');
    element.style.removeProperty('--arrow-path-length');
    element.style.removeProperty('--text-arrow-color');
  });

  frame.querySelectorAll('svg').forEach((svg) => {
    const lines = [...svg.querySelectorAll('line, path')].filter(isArrowDrawableLine);
    const arrowHeads = [...svg.querySelectorAll('polygon')].filter((polygon) => polygon.closest('defs') == null);
    if (!isArrowSvg(svg, lines, arrowHeads)) return;

    lines.forEach((line) => {
      const length = getSvgPathLength(line);
      if (!length) return;
      line.classList.add('arrow-draw-line');
      line.style.setProperty('--arrow-path-length', `${Math.ceil(length)}`);
      prepareMarkerArrowHead(line, reduceMotion);
    });
    arrowHeads.forEach((head) => head.classList.add('arrow-head-reveal'));
  });

  frame.querySelectorAll('span, div').forEach((element) => {
    const text = element.textContent.trim();
    if (!['→', '←', '↓', '↑'].includes(text)) return;
    if (element.children.length) return;
    element.style.setProperty('--text-arrow-color', getComputedStyle(element).color);
    element.classList.add('text-arrow-reveal');
    element.dataset.arrowDirection = text;
    if (isJourneySlide && text === '→') element.classList.add('journey-arrow-reveal');
  });

  if (isJourneySlide) {
    const progressLine = [...section.querySelectorAll('div')]
      .find((element) => {
        const style = element.getAttribute('style') || '';
        return style.includes('left:12.5%') && style.includes('background:var(--pos)');
      });
    progressLine?.classList.add('journey-progress-line');
    progressLine?.querySelector('span')?.classList.add('journey-progress-head');

    const failureMarker = [...section.querySelectorAll('span')]
      .find((element) => {
        const style = element.getAttribute('style') || '';
        return style.includes('width:52px') && element.querySelector('path[fill="var(--warn)"]');
      });
    failureMarker?.classList.add('journey-failure-marker');

    const ahaMarker = [...section.querySelectorAll('span')]
      .find((element) => {
        const style = element.getAttribute('style') || '';
        return style.includes('width:40px')
          && style.includes('background:var(--frame)')
          && style.includes('color:var(--pos)')
          && element.textContent.trim() === '✓';
      });
    ahaMarker?.classList.add('journey-pulse-marker');
  }
}

function prepareMarkerArrowHead(line, reduceMotion) {
  const markerEnd = line.getAttribute('marker-end');
  if (!markerEnd || reduceMotion) return;

  line.dataset.originalMarkerEnd = markerEnd;
  line.removeAttribute('marker-end');
  line.classList.add('arrow-marker-line');
  line.addEventListener('animationend', (event) => {
    if (event.animationName !== 'arrow-line-draw') return;
    if (!line.isConnected || !line.dataset.originalMarkerEnd) return;
    line.setAttribute('marker-end', line.dataset.originalMarkerEnd);
    delete line.dataset.originalMarkerEnd;
  }, { once: true });
}

function prepareMetricCountUp(frame) {
  if (!frame || editMode || isPrintRoute()) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const metricTargets = findMetricCountTargets(frame);

  metricTargets.forEach((target) => {
    if (!target || target.querySelector('.count-up-number')) return;
    const countSpans = wrapCountUpNumbers(target);
    if (!countSpans.length) return;
    window.setTimeout(() => {
      if (!target.isConnected) return;
      startMetricCountUp(countSpans);
    }, getMetricCountStartDelay(target));
  });
}

function findMetricCountTargets(frame) {
  const targets = [
    ...frame.querySelectorAll('.card .stat-val .up'),
    ...frame.querySelectorAll('.card .stat-val[style*="color: var(--pos)"], .card .stat-val[style*="color:var(--pos)"]'),
    ...frame.querySelectorAll('.card [style*="color: var(--pos)"], .card [style*="color:var(--pos)"]'),
  ];

  return [...new Set(targets)].filter((target, _index, allTargets) => {
    if (!/\d/.test(target.textContent)) return false;
    if (!target.closest('.card')) return false;
    if (target.closest('.project-summary-card')) return false;
    if (target.closest('.pill-success')) return false;
    if (target.closest('[data-label^="1-4"]')) return false;
    if (allTargets.some((candidate) => candidate !== target && candidate.contains(target))) return false;
    return true;
  });
}

function wrapCountUpNumbers(target) {
  const spans = [];
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!/\d/.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
      if (node.parentElement?.closest('image-slot, script, style, .count-up-number')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  textNodes.forEach((node) => {
    const fragment = document.createDocumentFragment();
    const text = node.nodeValue;
    let lastIndex = 0;

    text.replace(/\d+(?:\.\d+)?/g, (match, offset) => {
      if (!isCountableMetricNumber(text, match, offset)) return match;
      if (offset > lastIndex) fragment.append(text.slice(lastIndex, offset));
      const span = document.createElement('span');
      span.className = 'count-up-number';
      span.dataset.countOriginal = match;
      span.style.setProperty('--count-width', `${match.length}ch`);
      span.textContent = formatCountValue(0, getDecimalPlaces(match));
      fragment.append(span);
      spans.push(span);
      lastIndex = offset + match.length;
      return match;
    });

    if (lastIndex < text.length) fragment.append(text.slice(lastIndex));
    node.replaceWith(fragment);
  });

  return spans;
}

function isCountableMetricNumber(text, match, offset) {
  const nextText = text.slice(offset + match.length, offset + match.length + 2);
  return nextText !== '개월';
}

function getMetricCountStartDelay(target) {
  const revealItem = target.closest('.reveal-item');
  if (!revealItem) return 180;
  const delay = getComputedStyle(revealItem).getPropertyValue('--reveal-delay').trim();
  return parseCssTime(delay) + 460;
}

function parseCssTime(value) {
  if (!value) return 0;
  if (value.endsWith('ms')) return Number.parseFloat(value) || 0;
  if (value.endsWith('s')) return (Number.parseFloat(value) || 0) * 1000;
  return Number.parseFloat(value) || 0;
}

function startMetricCountUp(spans) {
  const startTime = performance.now();
  const baseDuration = 760;

  function tick(now) {
    let isDone = true;
    spans.forEach((span, index) => {
      if (!span.isConnected) return;
      const original = span.dataset.countOriginal;
      const target = Number.parseFloat(original);
      const decimals = getDecimalPlaces(original);
      const delay = index * 45;
      const elapsed = now - startTime - delay;
      const progress = Math.max(0, Math.min(1, elapsed / baseDuration));
      const eased = 1 - Math.pow(1 - progress, 3);
      span.textContent = formatCountValue(target * eased, decimals);
      span.classList.toggle('is-counting', progress > 0 && progress < 1);
      if (progress < 1) isDone = false;
    });

    if (!isDone) requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

function getDecimalPlaces(value) {
  return (String(value).split('.')[1] || '').length;
}

function formatCountValue(value, decimals) {
  return value.toFixed(decimals);
}

function isArrowDrawableLine(element) {
  const stroke = element.getAttribute('stroke');
  if (!stroke || stroke === 'none') return false;
  if (element.closest('defs')) return false;
  if (element.tagName.toLowerCase() === 'path' && element.getAttribute('fill') && element.getAttribute('fill') !== 'none') return false;
  return true;
}

function isArrowSvg(svg, lines, arrowHeads) {
  if (svg.querySelector('[marker-end]')) return true;
  if (svg.dataset.role?.includes('arrow')) return true;
  if (arrowHeads.length && lines.length) return true;
  return lines.length >= 3 && !svg.closest('[style*="width:34px"], [style*="width:56px"], [style*="width:28px"]');
}

function getSvgPathLength(element) {
  try {
    if (typeof element.getTotalLength === 'function') return element.getTotalLength();
  } catch (error) {
    return 0;
  }

  if (element.tagName.toLowerCase() !== 'line') return 0;
  const x1 = Number.parseFloat(element.getAttribute('x1') || '0');
  const y1 = Number.parseFloat(element.getAttribute('y1') || '0');
  const x2 = Number.parseFloat(element.getAttribute('x2') || '0');
  const y2 = Number.parseFloat(element.getAttribute('y2') || '0');
  return Math.hypot(x2 - x1, y2 - y1);
}

function handleImagePreviewMove(event) {
  if (editMode || isPrintRoute()) return;
  imagePreviewPointer = { x: event.clientX, y: event.clientY };
  const slot = findPreviewSlotAtPoint(event.clientX, event.clientY);
  if (!slot) {
    hideImagePreviewTrigger();
    return;
  }
  showImagePreviewTrigger(slot);
}

function handleImagePreviewClick(event) {
  if (editMode || isPrintRoute()) return;
  const slot = findPreviewSlotAtPoint(event.clientX, event.clientY);
  if (!slot) return;
  event.preventDefault();
  event.stopPropagation();
  openImagePreviewModal(slot);
}

function showImagePreviewTrigger(slot) {
  if (slot === imagePreviewSlot && imagePreviewTriggerEl?.classList.contains('is-visible')) return;
  imagePreviewSlot = slot;

  if (!imagePreviewTriggerEl) {
    imagePreviewTriggerEl = document.createElement('div');
    imagePreviewTriggerEl.className = 'image-preview-trigger';
    imagePreviewTriggerEl.setAttribute('aria-hidden', 'true');
    imagePreviewTriggerEl.innerHTML = '<span class="image-preview-trigger__icon"></span>';
    document.body.appendChild(imagePreviewTriggerEl);
  }

  const rect = slot.getBoundingClientRect();
  imagePreviewTriggerEl.style.left = `${rect.left + rect.width / 2}px`;
  imagePreviewTriggerEl.style.top = `${rect.top + rect.height / 2}px`;
  imagePreviewTriggerEl.classList.add('is-visible');
  scheduleImagePreviewTriggerHide();
}

function hideImagePreviewTrigger() {
  imagePreviewSlot = null;
  imagePreviewPointer = null;
  window.clearTimeout(imagePreviewTriggerTimer);
  imagePreviewTriggerTimer = null;
  imagePreviewTriggerEl?.classList.remove('is-visible');
}

function scheduleImagePreviewTriggerHide() {
  window.clearTimeout(imagePreviewTriggerTimer);
  imagePreviewTriggerTimer = window.setTimeout(validateImagePreviewTrigger, 300);
}

function validateImagePreviewTrigger() {
  if (!imagePreviewSlot || !imagePreviewPointer) {
    hideImagePreviewTrigger();
    return;
  }

  if (findPreviewSlotAtPoint(imagePreviewPointer.x, imagePreviewPointer.y) !== imagePreviewSlot) {
    hideImagePreviewTrigger();
    return;
  }

  scheduleImagePreviewTriggerHide();
}

function handleWindowMouseOut(event) {
  if (!event.relatedTarget) hideImagePreviewTrigger();
}

function handleVisibilityChange() {
  if (document.hidden) hideImagePreviewTrigger();
}

function handleCoverParallax(event) {
  if (viewMode !== 'hold' || editMode || isPrintRoute()) return;
  const frame = event.target.closest?.('.slide-frame');
  const cover = frame?.querySelector('#project-1-cover-image, #project-2-cover-image');
  if (!cover) {
    resetCoverParallax();
    return;
  }

  const rect = frame.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width - 0.5) * 16;
  const y = ((event.clientY - rect.top) / rect.height - 0.5) * 16;
  cover.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.025)`;
}

function resetCoverParallax() {
  stage.querySelectorAll('#project-1-cover-image, #project-2-cover-image').forEach((cover) => {
    cover.style.transform = '';
  });
}

function openImagePreviewModal(slot) {
  const src = getPreviewTargetSrc(slot);
  if (!src) return;
  hideImagePreviewTrigger();

  if (!imagePreviewModalEl) {
    imagePreviewModalEl = document.createElement('div');
    imagePreviewModalEl.className = 'image-preview-modal';
    imagePreviewModalEl.setAttribute('role', 'dialog');
    imagePreviewModalEl.setAttribute('aria-modal', 'true');
    imagePreviewModalEl.innerHTML = `
      <button class="image-preview-modal__close" type="button" aria-label="닫기">×</button>
      <img alt="">
    `;
    imagePreviewModalEl.addEventListener('click', (modalEvent) => {
      if (modalEvent.target === imagePreviewModalEl) closeImagePreviewModal();
    });
    imagePreviewModalEl.querySelector('button').addEventListener('click', closeImagePreviewModal);
    document.body.appendChild(imagePreviewModalEl);
  }

  const image = imagePreviewModalEl.querySelector('img');
  const fallbackSrc = toAbsoluteUrl(src);
  image.onerror = () => {
    if (image.src !== fallbackSrc) image.src = fallbackSrc;
  };
  image.src = getPreviewImageSrc(slot, src);
  image.alt = slot.getAttribute('placeholder') || slot.getAttribute('alt') || '확대 이미지';
  imagePreviewModalEl.classList.add('is-visible');
}

function closeImagePreviewModal() {
  const image = imagePreviewModalEl?.querySelector('img');
  if (image) {
    image.onerror = null;
    image.removeAttribute('src');
    image.removeAttribute('alt');
  }
  imagePreviewModalEl?.classList.remove('is-visible');
}

function findPreviewSlotAtPoint(clientX, clientY) {
  if (clientX == null || clientY == null) return null;
  return [...stage.querySelectorAll('.slide-frame')]
    .flatMap((frame) => [...frame.querySelectorAll('image-slot, img[src]')])
    .find((imageTarget) => {
      if (imageTarget.matches('#project-1-cover-image, #project-2-cover-image')) return false;
      if (!getPreviewTargetSrc(imageTarget)) return false;
      const rect = imageTarget.getBoundingClientRect();
      return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    }) || null;
}

function getPreviewTargetSrc(target) {
  if (target.matches?.('image-slot')) {
    return target.shadowRoot?.querySelector('.frame img')?.getAttribute('src') || target.getAttribute('src') || '';
  }

  return target.getAttribute('src') || '';
}

function getPreviewImageSrc(target, src) {
  if (!target.matches?.('image-slot')) return toAbsoluteUrl(src);
  const originalSrc = src.replace(
    /^assets\/replacements\/(.+)\.png$/,
    'assets/replacements/originals/$1-original.png',
  );
  return toAbsoluteUrl(originalSrc);
}

function toAbsoluteUrl(src) {
  if (src.startsWith('data:') || src.startsWith('blob:')) return src;
  return new URL(src, `${location.origin}/`).href;
}

function updateActiveSlide() {
  const slide = slides[activeIndex];
  slideMeta.textContent = `${slide.id} / ${String(slides.length).padStart(2, '0')}`;
  slideTitle.textContent = slide.label;
  if (location.hash !== `#${slide.id}`) {
    history.replaceState(null, '', `#${slide.id}`);
  }

  document.querySelectorAll('.slide-tab').forEach((button, buttonIndex) => {
    button.classList.toggle('active', buttonIndex === activeIndex);
  });
  document.querySelector('.slide-tab.active')?.scrollIntoView({ block: 'nearest' });
}

function readIndexFromHash() {
  const raw = location.hash.replace('#', '');
  const index = slides.findIndex((slide) => slide.id === raw);
  return index >= 0 ? index : 0;
}

function applyScale() {
  if (scaleMode === 'fit') setScale(getFitScale());
  else setScale(stageScale);
}

function getFitScale() {
  const availableW = stageWrap.clientWidth - 40;
  const availableH = stageWrap.clientHeight - 40;
  const scale = viewMode === 'scroll'
    ? Math.min(1, availableW / 1920)
    : Math.min(1, availableW / 1920, availableH / 1080);
  return clampScale(scale);
}

function setScale(nextScale, options = {}) {
  const previousScale = stageScale;
  const before = getViewportPoint(options.clientX, options.clientY);
  stageScale = clampScale(nextScale);
  stage.style.setProperty('--stage-scale', stageScale);
  stage.dataset.scale = `${Math.round(stageScale * 100)}%`;

  if (options.preserveCenter || options.clientX != null) {
    const ratio = stageScale / previousScale;
    stageWrap.scrollLeft = (stageWrap.scrollLeft + before.x) * ratio - before.x;
    stageWrap.scrollTop = (stageWrap.scrollTop + before.y) * ratio - before.y;
  }
}

function handleWheelZoom(event) {
  if (!event.target.closest('.stage-wrap')) return;
  if (!event.metaKey && !event.ctrlKey) return;
  event.preventDefault();
  scaleMode = 'manual';
  const nextScale = stageScale * Math.exp(-event.deltaY * ZOOM_SPEED);
  setScale(nextScale, {
    clientX: event.clientX,
    clientY: event.clientY,
  });
}

function getViewportPoint(clientX, clientY) {
  const rect = stageWrap.getBoundingClientRect();
  return {
    x: clientX == null ? stageWrap.clientWidth / 2 : clientX - rect.left,
    y: clientY == null ? stageWrap.clientHeight / 2 : clientY - rect.top,
  };
}

function clampScale(value) {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, value));
}

function handleKeys(event) {
  if (event.key === 'Escape' && imagePreviewModalEl?.classList.contains('is-visible')) {
    event.preventDefault();
    closeImagePreviewModal();
    return;
  }

  if (editMode && selectedElement && isBoldShortcut(event)) {
    event.preventDefault();
    if (isTextEditorTarget(event.target)) toggleEditorInlineBold();
    return;
  }

  if (editMode && isUndoShortcut(event)) {
    event.preventDefault();
    undoLastEdit();
    return;
  }

  if (editMode && event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    saveSelectedSlide().catch((error) => {
      console.error(error);
      saveEditBtn.textContent = 'Error';
    });
    return;
  }

  if (editMode && selectedElement && (event.key === 'Delete' || event.key === 'Backspace')) {
    if (isTypingInFormControl(event.target)) return;
    event.preventDefault();
    removeSelectedElement();
    return;
  }

  if (isSlideNavigationBlocked(event.target)) return;

  if (event.key === 'ArrowLeft') goTo(activeIndex - 1);
  if (event.key === 'ArrowRight') goTo(activeIndex + 1);
}

function isTypingInFormControl(target) {
  return Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

function isSlideNavigationBlocked(target) {
  return editMode && (
    isTypingInFormControl(target) ||
    Boolean(target?.closest?.('#editorPanel'))
  );
}

function isUndoShortcut(event) {
  return (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'z';
}

function isBoldShortcut(event) {
  return (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'b';
}

async function toggleViewMode() {
  viewMode = viewMode === 'hold' ? 'scroll' : 'hold';
  syncViewModeControl();
  scaleMode = 'fit';
  clearSelection();

  if (viewMode === 'scroll') {
    await renderScrollSlides();
    applyScale();
    requestAnimationFrame(() => scrollToSlide(activeIndex, 'auto'));
  } else {
    await renderHoldSlide(activeIndex);
    applyScale();
  }
}

function syncViewModeControl() {
  viewModeBtn.textContent = viewMode === 'hold' ? 'Hold' : 'Scroll';
  viewModeBtn.classList.toggle('active', viewMode === 'scroll');
  document.body.classList.toggle('hold-view', viewMode === 'hold' && !isPrintRoute());
  document.body.classList.toggle('scroll-view', viewMode === 'scroll' && !isPrintRoute());
}

async function toggleEditMode() {
  editMode = !editMode;
  syncEditorVisibility();
  clearSelection();

  if (viewMode === 'scroll') await renderScrollSlides();
  else await renderHoldSlide(activeIndex);
  applyScale();
}

function syncEditorVisibility() {
  editModeBtn.classList.toggle('active', editMode);
  editModeBtn.setAttribute('aria-expanded', String(editMode));
  editorPanel.hidden = !editMode;
  workspaceBody.classList.toggle('editor-open', editMode);
  stage.classList.toggle('edit-mode', editMode);
}

function scrollToSlide(index, behavior = 'smooth') {
  const frame = stage.querySelector(`[data-index="${index}"]`);
  if (!frame) return;
  const top = frame.offsetTop - 24;
  stageWrap.scrollTo({ top, left: Math.max(0, (stageWrap.scrollWidth - stageWrap.clientWidth) / 2), behavior });
}

function handleStageWrapScroll() {
  hideImagePreviewTrigger();
  handleStageScroll();
}

function handleStageScroll() {
  if (viewMode !== 'scroll') return;
  const frames = [...stage.querySelectorAll('.slide-frame')];
  if (!frames.length) return;

  const viewportCenter = stageWrap.scrollTop + stageWrap.clientHeight / 2;
  let nearestIndex = activeIndex;
  let nearestDistance = Infinity;

  frames.forEach((frame) => {
    const center = frame.offsetTop + frame.offsetHeight / 2;
    const distance = Math.abs(center - viewportCenter);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = Number(frame.dataset.index);
    }
  });

  if (nearestIndex !== activeIndex) {
    activeIndex = nearestIndex;
    updateActiveSlide();
  }
}

function handleStagePointerDown(event) {
  if (!editMode || isPrintRoute()) return;
  if (event.button !== 0 || event.pointerType === 'touch') return;
  if (isTypingInFormControl(event.target)) return;

  const frame = event.target.closest('.slide-frame');
  if (!frame) return;

  const target = findEditableTarget(event.target);
  if (!target) return;

  event.preventDefault();
  event.stopPropagation();
  selectElement(target, Number(frame.dataset.index));

  const section = frame.querySelector('.s');
  const computed = getComputedStyle(target);
  const initialPosition = computed.position;
  const startLeft = readPixelStyle(target, 'left');
  const startTop = readPixelStyle(target, 'top');

  activeDrag = {
    pointerId: event.pointerId,
    element: target,
    slideIndex: Number(frame.dataset.index),
    section,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startLeft,
    startTop,
    initialPosition,
    hasMoved: false,
    snapshotPushed: false,
  };

  target.setPointerCapture?.(event.pointerId);
  target.classList.add('dragging-target');
  window.addEventListener('pointermove', handleStagePointerMove);
  window.addEventListener('pointerup', handleStagePointerUp);
  window.addEventListener('pointercancel', handleStagePointerUp);
}

function handleStagePointerMove(event) {
  if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;
  const dx = (event.clientX - activeDrag.startClientX) / stageScale;
  const dy = (event.clientY - activeDrag.startClientY) / stageScale;

  if (!activeDrag.hasMoved && Math.hypot(dx, dy) < 3) return;
  if (!activeDrag.snapshotPushed) {
    pushUndoSnapshot();
    activeDrag.snapshotPushed = true;
  }

  activeDrag.hasMoved = true;
  suppressNextStageClick = true;
  moveElementBy(activeDrag.element, activeDrag.startLeft + dx, activeDrag.startTop + dy, activeDrag.initialPosition);
  dirtySlideIndex = activeDrag.slideIndex;
  saveEditBtn.textContent = 'Save *';
}

function handleStagePointerUp(event) {
  if (!activeDrag || event.pointerId !== activeDrag.pointerId) return;

  activeDrag.element.releasePointerCapture?.(activeDrag.pointerId);
  activeDrag.element.classList.remove('dragging-target');

  if (activeDrag.hasMoved) {
    markDirty();
    hydrateControlsFromSelection();
  }

  activeDrag = null;
  window.removeEventListener('pointermove', handleStagePointerMove);
  window.removeEventListener('pointerup', handleStagePointerUp);
  window.removeEventListener('pointercancel', handleStagePointerUp);
}

function moveElementBy(element, left, top, initialPosition) {
  if (initialPosition === 'static') element.style.position = 'relative';
  element.style.left = `${roundPosition(left)}px`;
  element.style.top = `${roundPosition(top)}px`;
}

function readPixelStyle(element, property) {
  const value = element.style[property];
  if (value && value.endsWith('px')) return Number.parseFloat(value) || 0;
  return 0;
}

function roundPosition(value) {
  return Math.round(value * 10) / 10;
}

function handleStageClick(event) {
  if (!editMode) return;
  if (suppressNextStageClick) {
    suppressNextStageClick = false;
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  const frame = event.target.closest('.slide-frame');
  if (!frame) return;
  const target = findEditableTarget(event.target);
  if (!target) {
    clearSelection();
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  selectElement(target, Number(frame.dataset.index));
}

function handleOverviewProjectClick(event) {
  if (editMode || isPrintRoute()) return;
  const card = event.target.closest('.overview-project-card[data-target-slide]');
  if (!card || !stage.contains(card)) return;
  event.preventDefault();
  event.stopPropagation();
  openOverviewProject(card);
}

function handleOverviewProjectKeydown(event) {
  if (editMode || isPrintRoute()) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const card = event.target.closest('.overview-project-card[data-target-slide]');
  if (!card || !stage.contains(card)) return;
  event.preventDefault();
  event.stopPropagation();
  openOverviewProject(card);
}

function openOverviewProject(card) {
  const index = slides.findIndex((slide) => slide.id === card.dataset.targetSlide);
  if (index >= 0) goTo(index);
}

function handleOverviewProjectHover(event) {
  const card = event.target.closest?.('.overview-project-card');
  if (card === overviewHoverCard) return;
  clearOverviewProjectHover();
  if (!card || !stage.contains(card)) return;
  overviewHoverCard = card;
  overviewHoverCard.classList.add('is-hovered');
}

function clearOverviewProjectHover() {
  overviewHoverCard?.classList.remove('is-hovered');
  overviewHoverCard = null;
}

function handleProjectSummaryHover(event) {
  const card = event.target.closest?.('.project-summary-card');
  if (card === projectSummaryHoverCard) return;
  clearProjectSummaryHover();
  if (!card || !stage.contains(card)) return;
  projectSummaryHoverCard = card;
  projectSummaryHoverCard.classList.add('is-hovered');
}

function clearProjectSummaryHover() {
  projectSummaryHoverCard?.classList.remove('is-hovered');
  projectSummaryHoverCard = null;
}

function findEditableTarget(start) {
  if (selectionMode === 'block') return findEditableBlockTarget(start);

  const candidate = start.closest(TEXT_SELECTOR);
  if (!candidate || !stage.contains(candidate)) return null;
  if (candidate.matches('.s, .card, .row')) return null;
  if (!candidate.textContent.trim()) return null;
  if (candidate.querySelector(TEXT_SELECTOR)) {
    const directText = [...candidate.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    if (!directText) return null;
  }
  return candidate;
}

function findEditableBlockTarget(start) {
  const section = start.closest('.slide-frame > .s');
  if (!section) return null;

  let candidate = start.closest(BLOCK_SELECTOR);
  while (candidate && candidate !== section) {
    if (stage.contains(candidate) && isEditableBlock(candidate)) return candidate;
    candidate = candidate.parentElement?.closest(BLOCK_SELECTOR);
  }

  return null;
}

function isEditableBlock(element) {
  return Boolean(
    element.textContent.trim() ||
    element.matches('image-slot, img, svg, figure') ||
    element.querySelector('image-slot, img, svg')
  );
}

function selectElement(element, slideIndex) {
  if (selectedElement) selectedElement.classList.remove('editable-target');
  selectedElement = element;
  selectedSlideIndex = slideIndex;
  selectedElement.classList.add('editable-target');
  hydrateControlsFromSelection();
}

function hydrateControlsFromSelection() {
  isApplyingControls = true;
  if (!selectedElement) {
    editorTargetLabel.textContent = '선택 없음';
    selectionModeInput.value = selectionMode;
    stylePresetInput.value = '';
    stylePresetStatus.textContent = '선택 없음';
    setEditorInputHtml('');
    setEditorInputDisabled(false);
    fontSizeInput.value = '';
    fontWeightInput.value = '';
    textAlignInput.value = '';
    lineHeightInput.value = '';
    letterSpacingInput.value = '';
    boxWidthInput.value = '';
    boxHeightInput.value = '';
    marginTopInput.value = '';
    marginLeftInput.value = '';
    paddingInput.value = '';
    borderRadiusInput.value = '';
    colorInput.value = '#ffffff';
    isApplyingControls = false;
    return;
  }

  const computed = getComputedStyle(selectedElement);
  const activePreset = detectPreset(selectedElement);
  selectionModeInput.value = selectionMode;
  editorTargetLabel.textContent = `${selectionMode} · ${describeElement(selectedElement)} · slide ${slides[selectedSlideIndex].id}`;
  stylePresetInput.value = activePreset;
  stylePresetStatus.textContent = describePreset(activePreset, selectedElement);
  setEditorInputHtml(readEditorHtmlContent(selectedElement));
  setEditorInputDisabled(selectionMode === 'block' && hasElementChildren(selectedElement));
  fontSizeInput.value = toNumber(selectedElement.style.fontSize || computed.fontSize);
  fontWeightInput.value = selectedElement.style.fontWeight || normalizeFontWeight(computed.fontWeight);
  textAlignInput.value = selectedElement.style.textAlign || computed.textAlign;
  lineHeightInput.value = normalizeLineHeight(selectedElement.style.lineHeight || computed.lineHeight, computed.fontSize);
  letterSpacingInput.value = normalizeLetterSpacing(selectedElement.style.letterSpacing || computed.letterSpacing, computed.fontSize);
  colorInput.value = toHexColor(selectedElement.style.color || computed.color);
  boxWidthInput.value = toNumber(selectedElement.style.width);
  boxHeightInput.value = toNumber(selectedElement.style.height);
  marginTopInput.value = toNumber(selectedElement.style.marginTop);
  marginLeftInput.value = toNumber(selectedElement.style.marginLeft);
  paddingInput.value = toNumber(selectedElement.style.padding);
  borderRadiusInput.value = toNumber(selectedElement.style.borderRadius);
  isApplyingControls = false;
}

function updateSelectedStyle(property, rawValue, unit = '') {
  if (!selectedElement || isApplyingControls) return;
  pushUndoSnapshot();
  const value = rawValue === '' ? '' : `${rawValue}${unit}`;
  selectedElement.style[property] = value;
  markDirty();
}

function applyStylePreset(preset) {
  if (!selectedElement || isApplyingControls) return;
  pushUndoSnapshot();
  TYPE_PRESETS.forEach((name) => {
    selectedElement.classList.remove(name);
  });

  if (preset) {
    selectedElement.classList.add(preset);
    clearInlineTypeOverrides(selectedElement);
  }

  markDirty();
  hydrateControlsFromSelection();
}

function clearSelection() {
  if (selectedElement) selectedElement.classList.remove('editable-target');
  selectedElement = null;
  selectedSlideIndex = null;
  hydrateControlsFromSelection();
}

function markDirty() {
  dirtySlideIndex = selectedSlideIndex ?? activeIndex;
  syncSlideHtmlFromDom(dirtySlideIndex);
  saveEditBtn.textContent = 'Save *';
}

function syncSlideHtmlFromDom(slideIndex) {
  if (slideIndex == null) return;
  const frame = stage.querySelector(`.slide-frame[data-index="${slideIndex}"]`);
  const section = frame?.querySelector('.s');
  if (!section) return;
  slideHtml.set(slideIndex, getCleanSlideHtml(section));
}

function toggleSelectedBold() {
  if (!selectedElement || isApplyingControls) return;
  const computed = getComputedStyle(selectedElement);
  const currentWeight = Number.parseInt(selectedElement.style.fontWeight || computed.fontWeight, 10);
  const nextWeight = Number.isFinite(currentWeight) && currentWeight >= 700 ? '400' : '800';
  pushUndoSnapshot();
  selectedElement.style.fontWeight = nextWeight;
  fontWeightInput.value = nextWeight;
  markDirty();
}

function toggleEditorInlineBold() {
  if (!selectedElement || isApplyingControls || textContentInput.getAttribute('contenteditable') === 'false') return;
  pushUndoSnapshot();
  textContentInput.focus();
  ensureEditorSelection();
  isApplyingInlineBold = true;
  try {
    document.execCommand('bold');
  } finally {
    isApplyingInlineBold = false;
  }
  syncEditorInputToSelection();
  markDirty();
}

function syncEditorInputToSelection() {
  if (!selectedElement) return;
  applyEditorRichContent(selectedElement, getEditorInputHtml());
}

function removeSelectedElement() {
  if (!selectedElement) return;
  pushUndoSnapshot();
  const slideIndex = selectedSlideIndex;
  const element = selectedElement;
  selectedElement = null;
  selectedSlideIndex = null;
  element.remove();
  dirtySlideIndex = slideIndex;
  hydrateControlsFromSelection();
}

async function saveSelectedSlide() {
  const indexToSave = dirtySlideIndex ?? selectedSlideIndex ?? activeIndex;
  if (indexToSave == null) return;
  const frame = stage.querySelector(`.slide-frame[data-index="${indexToSave}"]`);
  const section = frame?.querySelector('.s');
  if (!section) {
    saveEditBtn.textContent = 'No slide';
    setTimeout(() => {
      saveEditBtn.textContent = 'Save';
    }, 1200);
    return;
  }

  const html = getCleanSlideHtml(section);
  const slide = slides[indexToSave];
  saveEditBtn.textContent = 'Saving...';
  const response = await fetch('/__api/save-slide', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ file: slide.file, html }),
  });

  if (!response.ok) {
    const result = await response.json().catch(() => ({ error: 'Save failed' }));
    throw new Error(result.error || 'Save failed');
  }

  slideHtml.set(indexToSave, html);
  dirtySlideIndex = null;
  saveEditBtn.textContent = 'Saved';
  setTimeout(() => {
    saveEditBtn.textContent = 'Save';
  }, 1200);
}

function pushUndoSnapshot() {
  const slideIndex = selectedSlideIndex ?? activeIndex;
  const frame = stage.querySelector(`.slide-frame[data-index="${slideIndex}"]`);
  const section = frame?.querySelector('.s');
  if (!section) return;

  const html = getCleanSlideHtml(section);
  const last = undoStack[undoStack.length - 1];
  if (last?.slideIndex === slideIndex && last.html === html) return;

  undoStack.push({
    slideIndex,
    html,
    selectedPath: selectedElement ? getElementPath(section, selectedElement) : null,
  });

  if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
}

async function undoLastEdit() {
  const snapshot = undoStack.pop();
  if (!snapshot) return;

  if (viewMode === 'hold' && activeIndex !== snapshot.slideIndex) {
    await goTo(snapshot.slideIndex);
  }

  let frame = stage.querySelector(`.slide-frame[data-index="${snapshot.slideIndex}"]`);
  if (!frame && viewMode === 'hold') {
    await renderHoldSlide(snapshot.slideIndex);
    frame = stage.querySelector(`.slide-frame[data-index="${snapshot.slideIndex}"]`);
  }

  const section = frame?.querySelector('.s');
  if (!section) return;

  section.outerHTML = snapshot.html;
  slideHtml.set(snapshot.slideIndex, snapshot.html);
  dirtySlideIndex = snapshot.slideIndex;
  saveEditBtn.textContent = 'Save *';

  const restoredSection = frame.querySelector('.s');
  const restoredSelection = snapshot.selectedPath ? findElementByPath(restoredSection, snapshot.selectedPath) : null;

  selectedElement = null;
  selectedSlideIndex = null;
  if (restoredSelection) selectElement(restoredSelection, snapshot.slideIndex);
  else clearSelection();
}

function getCleanSlideHtml(section) {
  const clone = section.cloneNode(true);
  clone.querySelectorAll('.editable-target, .dragging-target').forEach((element) => {
    element.classList.remove('editable-target');
    element.classList.remove('dragging-target');
  });
  clone.querySelectorAll('.reveal-item').forEach((element) => {
    element.classList.remove('reveal-item');
    element.classList.remove('timeline-rail-reveal');
    element.style.removeProperty('--reveal-delay');
  });
  clone.querySelectorAll('.arrow-draw-line, .arrow-marker-line, .arrow-head-reveal, .text-arrow-reveal, .journey-arrow-reveal, .journey-progress-line, .journey-progress-head, .journey-failure-marker, .journey-pulse-marker').forEach((element) => {
    if (element.classList.contains('arrow-marker-line') && element.dataset.originalMarkerEnd) {
      element.setAttribute('marker-end', element.dataset.originalMarkerEnd);
      delete element.dataset.originalMarkerEnd;
    }
    element.classList.remove('arrow-draw-line');
    element.classList.remove('arrow-marker-line');
    element.classList.remove('arrow-head-reveal');
    element.classList.remove('text-arrow-reveal');
    element.classList.remove('journey-arrow-reveal');
    element.classList.remove('journey-progress-line');
    element.classList.remove('journey-progress-head');
    element.classList.remove('journey-failure-marker');
    element.classList.remove('journey-pulse-marker');
    element.style.removeProperty('--arrow-path-length');
    element.style.removeProperty('--text-arrow-color');
    element.removeAttribute('data-arrow-direction');
  });
  clone.querySelectorAll('.count-up-number').forEach((element) => {
    element.replaceWith(element.dataset.countOriginal || element.textContent);
  });
  clone.classList.remove('editable-target');
  clone.classList.remove('dragging-target');
  clone.classList.remove('reveal-item');
  clone.classList.remove('timeline-rail-reveal');
  clone.style.removeProperty('--reveal-delay');
  return clone.outerHTML;
}

function getElementPath(root, element) {
  const path = [];
  let node = element;

  while (node && node !== root) {
    const parent = node.parentElement;
    if (!parent) return null;
    path.unshift([...parent.children].indexOf(node));
    node = parent;
  }

  return node === root ? path : null;
}

function findElementByPath(root, path) {
  if (!root || !Array.isArray(path)) return null;
  let node = root;

  for (const index of path) {
    node = node?.children?.[index] ?? null;
    if (!node) return null;
  }

  return node;
}

function normalizeFontWeight(value) {
  return String(value).replace(/[^\d]/g, '');
}

function detectPreset(element) {
  const matched = TYPE_PRESETS.find((preset) => element.classList.contains(preset));
  return matched || '';
}

function describePreset(preset, element) {
  if (preset) return `${preset} · class preset`;
  const tag = element.tagName.toLowerCase();
  return `${tag} · custom / inline`;
}

function describeElement(element) {
  const tag = element.tagName.toLowerCase();
  const className = [...element.classList].filter((name) => name !== 'editable-target').join('.');
  return className ? `${tag}.${className}` : tag;
}

function hasElementChildren(element) {
  return [...element.children].some((child) => child.nodeType === Node.ELEMENT_NODE);
}

function applyEditorRichContent(element, html) {
  const normalizedHtml = normalizeEditorHtml(html);
  element.innerHTML = normalizedHtml;
  const text = readEditorTextContent(element);

  if (shouldPreserveWhitespace(text) || normalizedHtml.includes('<br')) {
    element.style.whiteSpace = 'pre-wrap';
    element.dataset.editorPreserveBreaks = 'true';
    return;
  }

  if (element.dataset.editorPreserveBreaks === 'true') {
    element.style.whiteSpace = '';
    delete element.dataset.editorPreserveBreaks;
  }
}

function readEditorTextContent(element) {
  return element.innerText || element.textContent || '';
}

function readEditorHtmlContent(element) {
  return element.innerHTML || escapeHtml(element.textContent || '');
}

function getEditorInputHtml() {
  return textContentInput.innerHTML;
}

function setEditorInputHtml(html) {
  textContentInput.innerHTML = html;
}

function setEditorInputDisabled(disabled) {
  textContentInput.setAttribute('contenteditable', disabled ? 'false' : 'true');
  textContentInput.setAttribute('aria-disabled', String(disabled));
  inlineBoldBtn.disabled = disabled;
}

function isTextEditorTarget(target) {
  return Boolean(target?.closest?.('#textContentInput'));
}

function ensureEditorSelection() {
  const selection = window.getSelection();
  const existingRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (existingRange && textContentInput.contains(existingRange.commonAncestorContainer) && !existingRange.collapsed) return;
  if (existingRange && textContentInput.contains(existingRange.commonAncestorContainer)) {
    selectWordAtRange(existingRange);
    return;
  }

  const range = document.createRange();
  range.selectNodeContents(textContentInput);
  selection.removeAllRanges();
  selection.addRange(range);
}

function selectWordAtRange(range) {
  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE) return;

  const text = node.textContent || '';
  let start = range.startOffset;
  let end = range.startOffset;
  while (start > 0 && !/\s/.test(text[start - 1])) start -= 1;
  while (end < text.length && !/\s/.test(text[end])) end += 1;
  if (start === end) return;

  const wordRange = document.createRange();
  wordRange.setStart(node, start);
  wordRange.setEnd(node, end);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(wordRange);
}

function normalizeEditorHtml(html) {
  return html
    .replace(/<div><br><\/div>/g, '<br>')
    .replace(/<div>/g, '<br>')
    .replace(/<\/div>/g, '')
    .replace(/<strong\b([^>]*)>/g, '<b$1>')
    .replace(/<\/strong>/g, '</b>');
}

function handleRichTextPaste(event) {
  event.preventDefault();
  const text = event.clipboardData?.getData('text/plain') ?? '';
  document.execCommand('insertText', false, text);
}

function shouldPreserveWhitespace(value) {
  return /[\n\t]| {2,}|^ | $/.test(value);
}

function clearInlineTypeOverrides(element) {
  [
    'fontSize',
    'fontWeight',
    'lineHeight',
    'letterSpacing',
    'textAlign',
    'color',
  ].forEach((property) => {
    element.style[property] = '';
  });
}

function normalizeLineHeight(value, fontSize) {
  if (value === 'normal') return '';
  const number = Number.parseFloat(value);
  const size = Number.parseFloat(fontSize);
  if (!Number.isFinite(number) || !Number.isFinite(size) || size === 0) return '';
  return trimNumber(number / size);
}

function normalizeLetterSpacing(value, fontSize) {
  const number = Number.parseFloat(value);
  const size = Number.parseFloat(fontSize);
  if (!Number.isFinite(number) || !Number.isFinite(size) || size === 0) return '';
  return trimNumber(number / size);
}

function toNumber(value) {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? trimNumber(number) : '';
}

function trimNumber(value) {
  return String(Number.parseFloat(Number(value).toFixed(3)));
}

function toHexColor(color) {
  const match = String(color).match(/\d+/g);
  if (!match || match.length < 3) return '#ffffff';
  const [r, g, b] = match.slice(0, 3).map((part) => Number(part).toString(16).padStart(2, '0'));
  return `#${r}${g}${b}`;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
