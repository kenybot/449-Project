// ============================================================
// Game Architect Planner - frontend logic
// Talks to the Express API and shows live updates via Socket.IO.
// ============================================================

const API = ''; // same origin, so relative paths work
let token = localStorage.getItem('token') || null;
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');
let selectedProject = null;
let allProjects = [];   // cached for dropdowns
let socket = null;
let projectFilter = 'all'; // 'all' | 'mine'
let similarFor = null;     // project id the "Similar games" panel was loaded for

// Popular genres for the dropdowns; "Other" reveals a free-text box.
const POPULAR_GENRES = [
  'RPG', 'Survival', 'Platformer', 'Roguelike', 'Shooter',
  'Simulation', 'Strategy', 'Puzzle', 'Adventure', 'Action',
];

// ---------- tiny helpers ----------
const $ = (id) => document.getElementById(id);

// ---------- role helpers (UI only; the API enforces the same rules) ----------
const myId = () => (currentUser ? String(currentUser.id || currentUser._id) : null);
const isAdmin = () => !!currentUser && currentUser.role === 'admin';
const ownerIdOf = (p) => (p.owner ? String(p.owner._id || p.owner) : null);

function canModify(p) {
  if (!currentUser) return false;
  if (isAdmin()) return true;
  return ownerIdOf(p) === myId();
}

function toast(message, type = 'ok') {
  const t = $('toast');
  t.textContent = message;
  t.className = `toast ${type}`;
  setTimeout(() => t.classList.add('hidden'), 3000);
}

// Wrapper around fetch that adds the auth header and parses JSON.
async function api(pathname, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API + pathname, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = {};
  try { data = await res.json(); } catch (_) { /* no body */ }

  if (!res.ok) {
    // Show the first field-level validation message when there is one.
    const detail = data.errors && data.errors.length ? `: ${data.errors[0].message}` : '';
    const msg = (data.message || `Request failed (${res.status})`) + detail;
    if (res.status === 401 && token && pathname !== '/api/auth/login') {
      logout('Your session expired. Please log in again.');
    }
    throw new Error(msg);
  }
  return data;
}

// ---------- genre dropdowns ----------
// Fills a <select> with popular genres + an "Other…" option, and wires the
// matching custom-text box to show only when "Other" is picked.
function setupGenreSelect(selectId, otherWrapId) {
  const select = $(selectId);
  const otherWrap = $(otherWrapId);
  if (!select || select.dataset.ready) return; // only build once

  const options = ['— Select genre —', ...POPULAR_GENRES, 'Other…'];
  select.innerHTML = options
    .map((g) => `<option value="${g === '— Select genre —' ? '' : g}">${g}</option>`)
    .join('');

  select.onchange = () => {
    if (select.value === 'Other…') {
      otherWrap.classList.remove('hidden');
    } else {
      otherWrap.classList.add('hidden');
    }
  };
  select.dataset.ready = '1';
}

// Reads the effective genre value from a select + its "other" text box.
function readGenre(selectId, otherInputId) {
  const select = $(selectId);
  if (select.value === 'Other…') {
    return ($(otherInputId).value || '').trim();
  }
  return select.value;
}

// ---------- view switching ----------
function showApp() {
  $('authView').classList.add('hidden');
  $('appView').classList.remove('hidden');
  $('userBar').classList.remove('hidden');
  renderUserLabel();
  $('adminCard').classList.toggle('hidden', !isAdmin());
  if (isAdmin()) loadAdmin();
  setupGenreSelect('projGenre', 'projGenreOtherWrap');
  setupGenreSelect('genGenre', 'genGenreOtherWrap');
  connectSocket();
  loadProjects();
}

function renderUserLabel() {
  $('userLabel').innerHTML = currentUser
    ? `${escapeHtml(currentUser.name)} <span class="role-badge ${currentUser.role}">${currentUser.role}</span>`
    : '';
}

function showAuth() {
  $('appView').classList.add('hidden');
  $('authView').classList.remove('hidden');
  $('userBar').classList.add('hidden');
}

// ---------- auth ----------
$('tabLogin').onclick = () => {
  $('tabLogin').classList.add('active');
  $('tabRegister').classList.remove('active');
  $('loginForm').classList.remove('hidden');
  $('registerForm').classList.add('hidden');
};
$('tabRegister').onclick = () => {
  $('tabRegister').classList.add('active');
  $('tabLogin').classList.remove('active');
  $('registerForm').classList.remove('hidden');
  $('loginForm').classList.add('hidden');
};

$('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: { email: $('loginEmail').value, password: $('loginPassword').value },
    });
    saveSession(data);
    toast('Logged in');
  } catch (err) {
    toast(err.message, 'err');
  }
};

$('registerForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: {
        name: $('regName').value,
        email: $('regEmail').value,
        password: $('regPassword').value,
      },
    });
    saveSession(data);
    toast('Account created');
  } catch (err) {
    toast(err.message, 'err');
  }
};

function logout(message) {
  token = null;
  currentUser = null;
  selectedProject = null;
  similarFor = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  if (socket) {
    socket.disconnect();
    socket = null; // so the next login opens a fresh, authenticated socket
  }
  $('detailCard').classList.add('hidden');
  clearGenResult();
  showAuth();
  if (message) toast(message, 'err');
}

$('logoutBtn').onclick = () => logout();

function saveSession(data) {
  token = data.token;
  currentUser = data.user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(currentUser));
  showApp();
}

// ---------- projects CRUD ----------
async function loadProjects() {
  try {
    const data = await api(projectFilter === 'mine' ? '/api/projects?mine=true' : '/api/projects');
    allProjects = data.projects || [];
    renderProjects(allProjects);
    refreshSaveTargets(); // keep the AI "save to project" dropdown in sync
  } catch (err) {
    toast(err.message, 'err');
  }
}

function renderProjects(projects) {
  const list = $('projectList');
  list.innerHTML = '';
  if (projects.length === 0) {
    list.innerHTML = '<li class="muted">No projects yet.</li>';
    return;
  }
  projects.forEach((p) => {
    const li = document.createElement('li');
    li.className = 'project-item' + (selectedProject && selectedProject._id === p._id ? ' active' : '');
    const mine = ownerIdOf(p) === myId();
    const by = mine ? 'you' : (p.owner && p.owner.name) || 'unassigned';
    li.innerHTML = `<div class="pt">${escapeHtml(p.title)}${mine ? ' <span class="tag">yours</span>' : ''}</div>
      <div class="pg">${escapeHtml(p.genre || 'General')} · by ${escapeHtml(by)}</div>`;
    li.onclick = () => selectProject(p);
    list.appendChild(li);
  });
}

$('createForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/projects', {
      method: 'POST',
      body: {
        title: $('projTitle').value,
        genre: readGenre('projGenre', 'projGenreOther') || 'General',
        description: $('projDesc').value,
        nodes: [],
      },
    });
    toast('Project created');
    e.target.reset();
    await loadProjects();
    selectProject(data.project);
  } catch (err) {
    toast(err.message, 'err');
  }
};

$('refreshBtn').onclick = loadProjects;

function setFilter(f) {
  projectFilter = f;
  $('filterAll').classList.toggle('active', f === 'all');
  $('filterMine').classList.toggle('active', f === 'mine');
  loadProjects();
}
$('filterAll').onclick = () => setFilter('all');
$('filterMine').onclick = () => setFilter('mine');

function selectProject(p, { refreshList = true } = {}) {
  selectedProject = p;
  if (socket) socket.emit('join_project', p._id);
  $('detailCard').classList.remove('hidden');
  $('detailTitle').textContent = p.title;
  const owner = ownerIdOf(p) === myId() ? 'you' : (p.owner && p.owner.name) || 'unassigned';
  $('detailMeta').textContent =
    `${p.genre || 'General'} · owned by ${owner} · ${p.description || 'No description'}`;
  $('editDesc').value = p.description || '';

  // Role-aware controls (the server enforces these too).
  const editable = canModify(p);
  $('editForm').classList.toggle('hidden', !editable);
  $('deleteBtn').classList.toggle('hidden', !editable);
  $('readOnlyNote').classList.toggle('hidden', editable);
  $('exportBtn').classList.toggle('hidden', !isAdmin());

  renderNodes(p.nodes || []);

  // Load RAWG suggestions once per project (not on every live update).
  if (similarFor !== p._id) {
    similarFor = p._id;
    $('similarSearch').value = p.genre && p.genre !== 'General' ? p.genre : p.title;
    loadSimilarGames($('similarSearch').value);
  }

  if (refreshList) loadProjects(); // refresh highlight
}

function closeDetail() {
  selectedProject = null;
  similarFor = null;
  $('detailCard').classList.add('hidden');
  $('viewers').classList.add('hidden');
  if (socket) socket.emit('leave_project');
}

function renderNodes(nodes) {
  const box = $('nodeList');
  box.innerHTML = '';
  if (!nodes.length) {
    box.innerHTML = '<span class="muted">No nodes. Generate an architecture, then save it to this project.</span>';
    return;
  }
  box.appendChild(renderGraph(nodes));
}

// ---------- node graph renderer ----------
// Draws an SVG diagram: nodes laid out in columns by type, with lines
// connecting related nodes based on each node's `connections` array.
const TYPE_COLUMNS = ['Class', 'Component', 'StateMachine'];
const TYPE_COLORS = {
  Class: '#6c7bff',
  Component: '#3ad29f',
  StateMachine: '#ffb86c',
  Default: '#9aa0c3',
};

function renderGraph(nodes) {
  const wrap = document.createElement('div');
  wrap.className = 'graph-wrap';

  // --- legend ---
  const legend = document.createElement('div');
  legend.className = 'graph-legend';
  TYPE_COLUMNS.forEach((t) => {
    const item = document.createElement('span');
    item.className = 'legend-item';
    item.innerHTML = `<span class="dot" style="background:${TYPE_COLORS[t]}"></span>${t}`;
    legend.appendChild(item);
  });
  const hint = document.createElement('span');
  hint.className = 'graph-hint';
  hint.textContent = '🔍 Click the graph to enlarge';
  legend.appendChild(hint);
  wrap.appendChild(legend);

  // --- layout: group nodes into columns by type ---
  const columns = { Class: [], Component: [], StateMachine: [], Other: [] };
  nodes.forEach((n) => {
    const key = TYPE_COLUMNS.includes(n.type) ? n.type : 'Other';
    columns[key].push(n);
  });

  const colOrder = [...TYPE_COLUMNS, 'Other'].filter((c) => columns[c].length);
  const colW = 220;
  const rowH = 70;
  const nodeW = 170;
  const nodeH = 44;
  const padX = 30;
  const padY = 50;

  const maxRows = Math.max(...colOrder.map((c) => columns[c].length), 1);
  const width = colOrder.length * colW + padX;
  const height = maxRows * rowH + padY;

  // compute each node's position
  const pos = {};
  colOrder.forEach((col, ci) => {
    columns[col].forEach((n, ri) => {
      pos[n.id] = {
        x: padX + ci * colW,
        y: padY + ri * rowH,
        node: n,
      };
    });
  });

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('class', 'graph-svg');
  svg.setAttribute('width', '100%');

  // arrowhead marker
  const defs = document.createElementNS(svgNS, 'defs');
  defs.innerHTML = `<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5"
    markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 0 L 10 5 L 0 10 z" fill="#5a6192" /></marker>`;
  svg.appendChild(defs);

  // --- edges first (so they sit behind nodes) ---
  nodes.forEach((n) => {
    const from = pos[n.id];
    if (!from) return;
    (n.connections || []).forEach((targetId) => {
      const to = pos[targetId];
      if (!to) return;
      const line = document.createElementNS(svgNS, 'path');
      const x1 = from.x + nodeW;
      const y1 = from.y + nodeH / 2;
      const x2 = to.x;
      const y2 = to.y + nodeH / 2;
      const mx = (x1 + x2) / 2;
      // smooth cubic curve between the two node edges
      line.setAttribute('d', `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', '#5a6192');
      line.setAttribute('stroke-width', '1.5');
      line.setAttribute('marker-end', 'url(#arrow)');
      svg.appendChild(line);
    });
  });

  // --- nodes ---
  Object.values(pos).forEach(({ x, y, node }) => {
    const color = TYPE_COLORS[node.type] || TYPE_COLORS.Default;
    const g = document.createElementNS(svgNS, 'g');

    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', nodeW);
    rect.setAttribute('height', nodeH);
    rect.setAttribute('rx', 8);
    rect.setAttribute('fill', '#232845');
    rect.setAttribute('stroke', color);
    rect.setAttribute('stroke-width', '1.5');
    g.appendChild(rect);

    // color stripe on the left
    const stripe = document.createElementNS(svgNS, 'rect');
    stripe.setAttribute('x', x);
    stripe.setAttribute('y', y);
    stripe.setAttribute('width', 4);
    stripe.setAttribute('height', nodeH);
    stripe.setAttribute('rx', 2);
    stripe.setAttribute('fill', color);
    g.appendChild(stripe);

    const type = document.createElementNS(svgNS, 'text');
    type.setAttribute('x', x + 14);
    type.setAttribute('y', y + 17);
    type.setAttribute('fill', color);
    type.setAttribute('font-size', '9');
    type.setAttribute('font-weight', '700');
    type.textContent = (node.type || 'NODE').toUpperCase();
    g.appendChild(type);

    const label = document.createElementNS(svgNS, 'text');
    label.setAttribute('x', x + 14);
    label.setAttribute('y', y + 32);
    label.setAttribute('fill', '#e6e8f2');
    label.setAttribute('font-size', '12');
    label.textContent = truncate(node.label || node.id || '', 20);
    g.appendChild(label);

    svg.appendChild(g);
  });

  const scroller = document.createElement('div');
  scroller.className = 'graph-scroll';
  scroller.title = 'Click to enlarge';
  scroller.tabIndex = 0;
  scroller.setAttribute('role', 'button');
  scroller.setAttribute('aria-label', 'Open the architecture graph in a larger, zoomable view');
  scroller.appendChild(svg);
  scroller.addEventListener('click', () => openGraphViewer(svg));
  scroller.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openGraphViewer(svg);
    }
  });
  wrap.appendChild(scroller);
  return wrap;
}

// ---------- full-screen graph viewer (zoom + pan) ----------
// Opened by clicking a graph. Mouse wheel / pinch zooms toward the cursor,
// drag pans, and the toolbar has zoom in/out, Fit and 100% buttons.
// Keyboard: + / - zoom, 0 fit, 1 actual size, arrows pan, Esc closes.
function openGraphViewer(sourceSvg) {
  if (document.querySelector('.graph-viewer')) return;

  const vb = sourceSvg.viewBox.baseVal;
  const W = vb.width;
  const H = vb.height;
  const MIN_SCALE = 0.1;
  const MAX_SCALE = 6;
  const previouslyFocused = document.activeElement;

  const overlay = document.createElement('div');
  overlay.className = 'graph-viewer';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Architecture graph viewer');
  overlay.innerHTML = `
    <div class="gv-toolbar">
      <span class="gv-hint">Scroll to zoom · drag to move</span>
      <button type="button" class="btn btn-ghost small" data-act="out" aria-label="Zoom out">−</button>
      <span class="gv-zoom" aria-live="polite">100%</span>
      <button type="button" class="btn btn-ghost small" data-act="in" aria-label="Zoom in">+</button>
      <button type="button" class="btn btn-ghost small" data-act="fit">Fit</button>
      <button type="button" class="btn btn-ghost small" data-act="actual">100%</button>
      <button type="button" class="btn btn-primary small" data-act="close" aria-label="Close viewer">Close ✕</button>
    </div>
    <div class="gv-stage"><div class="gv-canvas"></div></div>`;

  const stage = overlay.querySelector('.gv-stage');
  const canvas = overlay.querySelector('.gv-canvas');
  const zoomLabel = overlay.querySelector('.gv-zoom');

  // Clone the diagram at its natural pixel size so it stays sharp when zoomed.
  const svg = sourceSvg.cloneNode(true);
  svg.removeAttribute('style');
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  canvas.appendChild(svg);

  let scale = 1;
  let x = 0;
  let y = 0;
  let fitted = true; // keep re-fitting on resize until the user zooms or pans

  function apply() {
    canvas.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  }

  function fit() {
    const r = stage.getBoundingClientRect();
    scale = Math.min(Math.max(Math.min((r.width - 40) / W, (r.height - 40) / H), MIN_SCALE), 3);
    x = (r.width - W * scale) / 2;
    y = (r.height - H * scale) / 2;
    fitted = true;
    apply();
  }

  // Zoom by `factor`, keeping the point (cx, cy) in the stage fixed.
  function zoomAt(factor, cx, cy) {
    const next = Math.min(Math.max(scale * factor, MIN_SCALE), MAX_SCALE);
    const k = next / scale;
    x = cx - (cx - x) * k;
    y = cy - (cy - y) * k;
    scale = next;
    fitted = false;
    apply();
  }

  function zoomCenter(factor) {
    const r = stage.getBoundingClientRect();
    zoomAt(factor, r.width / 2, r.height / 2);
  }

  function actualSize() {
    const r = stage.getBoundingClientRect();
    zoomAt(1 / scale, r.width / 2, r.height / 2);
  }

  // --- mouse wheel / trackpad ---
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false }
  );

  // --- drag to pan, two fingers to pinch ---
  const pointers = new Map();
  let pinchDist = 0;
  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.classList.add('grabbing');
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  stage.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (pointers.size === 1) {
      x += cur.x - prev.x;
      y += cur.y - prev.y;
      fitted = false;
      apply();
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const r = stage.getBoundingClientRect();
      if (pinchDist) zoomAt(dist / pinchDist, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      pinchDist = dist;
    }
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    pinchDist = 0;
    if (!pointers.size) stage.classList.remove('grabbing');
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('dblclick', (e) => {
    const r = stage.getBoundingClientRect();
    zoomAt(2, e.clientX - r.left, e.clientY - r.top);
  });

  // --- toolbar ---
  function close() {
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    document.body.classList.remove('no-scroll');
    overlay.remove();
    if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
  }
  const actions = {
    in: () => zoomCenter(1.25),
    out: () => zoomCenter(1 / 1.25),
    fit,
    actual: actualSize,
    close,
  };
  overlay.querySelector('.gv-toolbar').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (btn) actions[btn.dataset.act]();
  });
  // Click on the dark backdrop (not the diagram) also closes, as long as it wasn't a drag.
  let downAt = null;
  stage.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY, t: e.target }));
  stage.addEventListener('click', (e) => {
    const moved = downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5;
    if (!moved && e.target === stage) close();
  });

  // --- keyboard ---
  function onKey(e) {
    const step = 60;
    if (e.key === 'Escape') return close();
    if (e.key === '+' || e.key === '=') zoomCenter(1.25);
    else if (e.key === '-' || e.key === '_') zoomCenter(1 / 1.25);
    else if (e.key === '0') fit();
    else if (e.key === '1') actualSize();
    else if (e.key === 'ArrowLeft') ((x += step), (fitted = false), apply());
    else if (e.key === 'ArrowRight') ((x -= step), (fitted = false), apply());
    else if (e.key === 'ArrowUp') ((y += step), (fitted = false), apply());
    else if (e.key === 'ArrowDown') ((y -= step), (fitted = false), apply());
    else if (e.key === 'Tab') {
      // keep keyboard focus inside the dialog
      const btns = [...overlay.querySelectorAll('button')];
      const first = btns[0];
      const last = btns[btns.length - 1];
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      return;
    } else return;
    e.preventDefault();
  }
  function onResize() {
    if (fitted) fit();
  }
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);

  document.body.classList.add('no-scroll');
  document.body.appendChild(overlay);
  fit();
  overlay.querySelector('[data-act="close"]').focus();
}

function truncate(str, n) {
  return str.length > n ? str.slice(0, n - 1) + '…' : str;
}

// ---------- stats bar chart ----------
// A little summary: how many of each node type, plus total connections.
function renderStats(nodes) {
  const counts = {};
  let edges = 0;
  nodes.forEach((n) => {
    counts[n.type || 'Other'] = (counts[n.type || 'Other'] || 0) + 1;
    edges += (n.connections || []).length;
  });

  const total = nodes.length || 1;
  const wrap = document.createElement('div');
  wrap.className = 'stats';

  // summary pills
  const summary = document.createElement('div');
  summary.className = 'stats-summary';
  summary.innerHTML = `
    <span class="stat-pill"><b>${nodes.length}</b> nodes</span>
    <span class="stat-pill"><b>${edges}</b> connections</span>
    <span class="stat-pill"><b>${Object.keys(counts).length}</b> types</span>`;
  wrap.appendChild(summary);

  // bar per type
  Object.keys(counts).forEach((type) => {
    const color = TYPE_COLORS[type] || TYPE_COLORS.Default;
    const pct = Math.round((counts[type] / total) * 100);
    const row = document.createElement('div');
    row.className = 'bar-row';
    row.innerHTML = `
      <span class="bar-label">${escapeHtml(type)}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${pct}%;background:${color}"></span></span>
      <span class="bar-count">${counts[type]}</span>`;
    wrap.appendChild(row);
  });

  return wrap;
}

$('editForm').onsubmit = async (e) => {
  e.preventDefault();
  if (!selectedProject) return;
  try {
    const data = await api(`/api/projects/${selectedProject._id}`, {
      method: 'PUT',
      body: { description: $('editDesc').value },
    });
    selectedProject = data.project;
    selectProject(data.project);
    toast('Saved');
  } catch (err) {
    toast(err.message, 'err');
  }
};

$('deleteBtn').onclick = async () => {
  if (!selectedProject) return;
  if (!confirm(`Delete "${selectedProject.title}"?`)) return;
  try {
    await api(`/api/projects/${selectedProject._id}`, { method: 'DELETE' });
    toast('Project deleted');
    closeDetail();
    loadProjects();
  } catch (err) {
    toast(err.message, 'err');
  }
};

// ---------- AI generate ----------
let lastArchitecture = null;

$('generateForm').onsubmit = async (e) => {
  e.preventDefault();
  const btn = $('genBtn');
  btn.disabled = true;
  btn.textContent = 'Generating…';
  try {
    const data = await api('/api/architect/generate', {
      method: 'POST',
      body: { description: $('genDesc').value, genre: readGenre('genGenre', 'genGenreOther') || 'General' },
    });
    lastArchitecture = data.architecture;
    renderGenResult(data.architecture);
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Generate';
  }
};

function renderGenResult(arch) {
  const box = $('genResult');
  box.classList.remove('hidden');
  const badge = arch.fallback
    ? '<span class="badge warn">offline fallback</span>'
    : '<span class="badge">live AI</span>';

  const refs = (arch.referenceGames || []).length
    ? `<p class="refs"><span class="muted">Inspired by (RAWG):</span> ${arch.referenceGames
        .map((g) => `<span class="chip">${escapeHtml(g.name)}</span>`)
        .join(' ')}</p>`
    : '';

  box.innerHTML = `
    <h4>${escapeHtml(arch.title || 'Architecture')} ${badge}</h4>
    <p class="muted">${escapeHtml(arch.summary || '')}</p>
    ${refs}
    <div class="stats-row" id="genStats"></div>
    <div id="genGraph"></div>
    <div class="save-bar">
      <label class="grow">Save to project
        <select id="saveTarget" class="genre-select"></select>
      </label>
      <button id="applyBtn" class="btn btn-primary small">Save</button>
      <button id="discardBtn" class="btn btn-ghost small">Discard</button>
    </div>
    <input type="text" id="newProjName" class="hidden new-proj-input"
      placeholder="New project title" />`;

  $('genStats').appendChild(renderStats(arch.nodes || []));
  $('genGraph').appendChild(renderGraph(arch.nodes || []));

  refreshSaveTargets();

  // Toggle the "new project title" box when "Create new project…" is picked.
  $('saveTarget').onchange = () => {
    $('newProjName').classList.toggle('hidden', $('saveTarget').value !== '__new__');
  };
  // Prefill the new-project name with the AI title for convenience.
  $('newProjName').value = arch.title || 'New Project';

  $('applyBtn').onclick = applyArchitecture;
  $('discardBtn').onclick = clearGenResult;
}

// Fills the "Save to project" dropdown with existing projects + a create option.
function refreshSaveTargets() {
  const select = $('saveTarget');
  if (!select) return; // result panel not open
  const prev = select.value;
  const opts = [
    '<option value="">— Choose project —</option>',
    '<option value="__new__">➕ Create new project…</option>',
    ...allProjects.filter(canModify).map(
      (p) => `<option value="${p._id}">${escapeHtml(p.title)}${p.nodes && p.nodes.length ? ' (has ' + p.nodes.length + ' nodes)' : ''}</option>`
    ),
  ];
  select.innerHTML = opts.join('');
  if (prev) select.value = prev;
}

// Hide + reset the generated-plan panel (keeps the screen dynamic).
function clearGenResult() {
  lastArchitecture = null;
  const box = $('genResult');
  box.classList.add('hidden');
  box.innerHTML = '';
}

async function applyArchitecture() {
  if (!lastArchitecture) return;
  const target = $('saveTarget').value;

  if (!target) {
    toast('Choose a project to save to', 'err');
    return;
  }

  try {
    let project;

    if (target === '__new__') {
      // Create a fresh project from the generated plan.
      const title = ($('newProjName').value || lastArchitecture.title || 'New Project').trim();
      const res = await api('/api/projects', {
        method: 'POST',
        body: {
          title,
          genre: lastArchitecture.genre || 'General',
          description: lastArchitecture.summary || '',
          nodes: lastArchitecture.nodes,
        },
      });
      project = res.project;
      toast('New project created from plan');
    } else {
      // Saving into an existing project - warn if it would overwrite nodes.
      const existing = allProjects.find((p) => p._id === target);
      if (existing && existing.nodes && existing.nodes.length) {
        const ok = confirm(
          `"${existing.title}" already has ${existing.nodes.length} node(s).\n\n` +
          'Saving will overwrite them with the generated plan. Continue?'
        );
        if (!ok) return;
      }
      const res = await api(`/api/projects/${target}`, {
        method: 'PUT',
        body: { nodes: lastArchitecture.nodes },
      });
      project = res.project;
      toast('Architecture saved to project');
    }

    // Dynamic: clear the generated panel and show the saved project.
    clearGenResult();
    await loadProjects();
    selectProject(project);
  } catch (err) {
    toast(err.message, 'err');
  }
}

// ---------- Download as Doc (Google Docs friendly) ----------
// Builds a Word/Docs-compatible .doc file (HTML-based) and downloads it.
// Open it in Google Docs via File > Open > Upload.
$('docBtn').onclick = () => {
  if (!selectedProject) return;
  const p = selectedProject;
  const nodes = p.nodes || [];

  const rows = nodes
    .map((n) => {
      const conns = (n.connections || []).join(', ') || '—';
      return `<tr>
        <td>${escapeHtml(n.label || n.id || '')}</td>
        <td>${escapeHtml(n.type || '')}</td>
        <td>${escapeHtml(conns)}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><title>${escapeHtml(p.title)}</title></head>
<body style="font-family:Calibri,Arial,sans-serif;">
  <h1>${escapeHtml(p.title)}</h1>
  <p><b>Genre:</b> ${escapeHtml(p.genre || 'General')}</p>
  <p><b>Description:</b> ${escapeHtml(p.description || '—')}</p>
  <p><b>Total nodes:</b> ${nodes.length}</p>
  <h2>Architecture Nodes</h2>
  <table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse;">
    <tr style="background:#eee;"><th>Name</th><th>Type</th><th>Connections</th></tr>
    ${rows || '<tr><td colspan="3">No nodes</td></tr>'}
  </table>
  <p style="margin-top:24px;color:#888;font-size:11px;">
    Generated by Game Architect Planner
  </p>
</body></html>`;

  const blob = new Blob([html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${p.title.replace(/[^a-z0-9]+/gi, '_')}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Downloaded .doc — open it in Google Docs');
};

// ---------- GitHub export ----------
$('exportBtn').onclick = async () => {
  if (!selectedProject) return;
  if (!selectedProject.nodes || !selectedProject.nodes.length) {
    toast('This project has no nodes to export', 'err');
    return;
  }
  const repo = prompt('GitHub repo name to export to:', 'my-game-export');
  if (!repo) return;
  try {
    const data = await api('/api/export/github', {
      method: 'POST',
      body: { repo, projectId: selectedProject._id },
    });
    toast(`Exported ${data.files.length} files`);
    window.open(data.repoUrl, '_blank');
  } catch (err) {
    toast(err.message, 'err');
  }
};

// ---------- Socket.IO live updates ----------
function connectSocket() {
  if (socket) return;
  socket = io({ auth: { token } }); // the server rejects sockets without a valid JWT

  socket.on('connect', () => {
    console.log('[socket] connected');
    if (selectedProject) socket.emit('join_project', selectedProject._id); // re-join after reconnect
  });
  socket.on('connect_error', (err) => console.warn('[socket] connection refused:', err.message));

  // Another client (or this one) updated a project.
  socket.on('project_updated', (project) => {
    if (selectedProject && project._id === selectedProject._id) {
      selectProject(project, { refreshList: false });
      toast('Project updated in real time');
    }
    loadProjects();
    if (isAdmin()) loadAdmin();
  });
  socket.on('project_created', () => {
    loadProjects();
    if (isAdmin()) loadAdmin();
  });
  socket.on('project_deleted', async ({ id }) => {
    await loadProjects();
    // Close the detail view if the project we're looking at is gone.
    if (selectedProject && (id === selectedProject._id || !allProjects.some((p) => p._id === selectedProject._id))) {
      closeDetail();
      toast('This project was deleted', 'err');
    }
    if (isAdmin()) loadAdmin();
  });

  // Live presence: who else is viewing this project right now.
  socket.on('project_viewers', ({ projectId, viewers }) => {
    if (!selectedProject || projectId !== selectedProject._id) return;
    const others = viewers.filter((v) => v.id !== myId());
    const el = $('viewers');
    el.classList.toggle('hidden', others.length === 0);
    el.innerHTML = others.length
      ? `<span class="live-dot"></span> Also viewing: ${others.map((v) => escapeHtml(v.name)).join(', ')}`
      : '';
  });

  // An admin changed this user's role: update the UI immediately.
  socket.on('role_changed', ({ role }) => {
    currentUser.role = role;
    localStorage.setItem('user', JSON.stringify(currentUser));
    renderUserLabel();
    $('adminCard').classList.toggle('hidden', !isAdmin());
    if (isAdmin()) loadAdmin();
    if (selectedProject) selectProject(selectedProject, { refreshList: false });
    loadProjects();
    toast(`An admin changed your role to "${role}"`);
  });

  socket.on('account_deleted', () => logout('Your account was removed by an admin.'));
}

// ---------- RAWG: similar games ----------
async function loadSimilarGames(search) {
  const box = $('similarGames');
  box.innerHTML = '<span class="muted">Loading…</span>';
  try {
    const q = encodeURIComponent(search || 'indie');
    const data = await api(`/api/games/reference?search=${q}&limit=4`);
    if (!data.games.length) {
      box.innerHTML = '<span class="muted">No matching games found.</span>';
      return;
    }
    box.innerHTML = data.games
      .map((g) => `
        <a class="game-card" href="https://rawg.io/games/${encodeURIComponent(g.slug || g.id)}" target="_blank" rel="noopener">
          ${g.image ? `<img src="${escapeHtml(g.image)}" alt="" loading="lazy" />` : '<div class="img-ph">🎮</div>'}
          <div class="gc-body">
            <div class="gc-name">${escapeHtml(g.name)}</div>
            <div class="gc-meta">${escapeHtml((g.genres || []).slice(0, 2).join(', ') || '—')}</div>
            <div class="gc-meta">★ ${g.rating ?? '—'} · ${escapeHtml((g.released || '').slice(0, 4) || 'TBA')}</div>
          </div>
        </a>`)
      .join('') + (data.fallback ? '<p class="muted note">Showing sample data (RAWG key not configured).</p>' : '');
  } catch (err) {
    box.innerHTML = `<span class="muted">${escapeHtml(err.message)}</span>`;
  }
}

$('similarForm').onsubmit = (e) => {
  e.preventDefault();
  loadSimilarGames($('similarSearch').value.trim());
};

// ---------- Admin panel (admin role only) ----------
async function loadAdmin() {
  if (!isAdmin()) return;
  try {
    const [{ stats }, { users }] = await Promise.all([api('/api/admin/stats'), api('/api/admin/users')]);

    $('adminStats').innerHTML = `
      <span class="stat-pill"><b>${stats.users}</b> ${plural(stats.users, 'user')}</span>
      <span class="stat-pill"><b>${stats.admins}</b> ${plural(stats.admins, 'admin')}</span>
      <span class="stat-pill"><b>${stats.projects}</b> ${plural(stats.projects, 'project')}</span>
      <span class="stat-pill"><b>${stats.onlineSockets}</b> online</span>`;

    const list = $('userList');
    list.innerHTML = '';
    users.forEach((u) => {
      const self = u.id === myId();
      const li = document.createElement('li');
      li.className = 'user-item';
      li.innerHTML = `
        <div class="ui-main">
          <div class="pt">${escapeHtml(u.name)}${self ? ' <span class="tag">you</span>' : ''}</div>
          <div class="pg">${escapeHtml(u.email)} · ${u.projectCount} ${plural(u.projectCount, 'project')}</div>
        </div>
        <div class="ui-actions">
          <select aria-label="Role for ${escapeHtml(u.name)}" ${self ? 'disabled' : ''}>
            <option value="user" ${u.role === 'user' ? 'selected' : ''}>user</option>
            <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>admin</option>
          </select>
          ${self ? '' : '<button class="btn btn-danger small" type="button">Remove</button>'}
        </div>`;

      const select = li.querySelector('select');
      select.onchange = async () => {
        try {
          const res = await api(`/api/admin/users/${u.id}/role`, { method: 'PATCH', body: { role: select.value } });
          toast(res.message);
          loadAdmin();
        } catch (err) {
          toast(err.message, 'err');
          select.value = u.role;
        }
      };

      const removeBtn = li.querySelector('button');
      if (removeBtn) {
        removeBtn.onclick = async () => {
          if (!confirm(`Remove ${u.name} and their ${u.projectCount} ${plural(u.projectCount, 'project')}? This cannot be undone.`)) return;
          try {
            const res = await api(`/api/admin/users/${u.id}`, { method: 'DELETE' });
            toast(res.message);
            loadAdmin();
            loadProjects();
          } catch (err) {
            toast(err.message, 'err');
          }
        };
      }
      list.appendChild(li);
    });
  } catch (err) {
    toast(err.message, 'err');
  }
}

$('adminRefreshBtn').onclick = loadAdmin;

// ---------- utils ----------
function plural(n, word) {
  return n === 1 ? word : `${word}s`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------- boot ----------
if (token && currentUser) {
  // Verify the stored token is still valid, else show auth.
  api('/api/auth/me')
    .then((data) => {
      // Pick up role changes made while we were away.
      currentUser = data.user;
      localStorage.setItem('user', JSON.stringify(currentUser));
      showApp();
    })
    .catch(() => { showAuth(); });
} else {
  showAuth();
}
