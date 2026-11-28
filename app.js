/* BUNYAN - app.js  (البيانات تُحفظ في المتصفح عبر localStorage) */

const KEY = 'bunyan_data_v1';
const USERS_KEY = 'bunyan_users_v1', SESSION = 'bunyan_session_v1';
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
let allProjects = load(KEY);
let users = load(USERS_KEY);
let me = null; // المستخدم الحالي
// العميل يرى مشاريعه، والمهندس يرى المشاريع المسلَّمة له
const visible = () => allProjects.filter(p => me && (me.role === 'client' ? p.ownerId === me.id : p.engineerId === me.id));

// قائمة المواد (الأسعار أمثلة قابلة للتعديل عند الإدخال)
const CATALOG = [
  { name: 'إسمنت', unit: 'كيس', price: 7000 },
  { name: 'حديد تسليح', unit: 'طن', price: 900000 },
  { name: 'رمل', unit: 'م³', price: 15000 },
  { name: 'حصى', unit: 'م³', price: 20000 },
  { name: 'طابوق', unit: 'ألف', price: 250000 },
  { name: 'كاشي', unit: 'م²', price: 12000 },
  { name: 'صبغ', unit: 'جالون', price: 30000 },
  { name: 'أنابيب صحية', unit: 'متر', price: 5000 },
  { name: 'أسلاك كهرباء', unit: 'لفة', price: 45000 }
];

const $ = id => document.getElementById(id);
const save = () => localStorage.setItem(KEY, JSON.stringify(allProjects));
const saveUsers = () => localStorage.setItem(USERS_KEY, JSON.stringify(users));
const fmt = n => Number(n || 0).toLocaleString('en-US') + ' د.ع';
const num = n => Number(n || 0).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const sumExp = p => p.expenses.reduce((s, e) => s + e.amount, 0);
const sumMat = p => p.materials.reduce((s, m) => s + m.qty * m.price, 0);

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2400);
}

/* ---------- التنقل بين الصفحات ---------- */
const links = document.querySelectorAll('.menu a[data-page]');
function showPage(page) {
  document.querySelectorAll('.page-content').forEach(p => (p.hidden = true));
  const target = $(page + 'Page');
  if (target) target.hidden = false;
  links.forEach(l => l.classList.toggle('active', l.dataset.page === page));
  renderAll();
  if (page === 'profile') fillProfile();
  if (page === 'clientProfile') fillClientProfile();
  if (page === 'map') setTimeout(() => { if (map) { map.invalidateSize(); renderMap(true); } }, 0);
}
links.forEach(l => l.addEventListener('click', e => { e.preventDefault(); showPage(l.dataset.page); }));

/* ---------- المشاريع ---------- */
function addProject() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <h3>إنشاء مشروع جديد</h3>
      <form id="projectForm">
        <label for="pName">اسم المشروع</label>
        <input id="pName" required placeholder="مثلاً: بناء دار سكنية">
        <label for="pType">نوع المشروع</label>
        <select id="pType">${PROJECT_TYPES.map(t => `<option>${t}</option>`).join('')}</select>
        <label for="pGov">المحافظة</label>
        <select id="pGov" required><option value="">اختر المحافظة</option>${govOptions(me.client.governorate)}</select>
        <label for="pArea">القضاء / المنطقة</label>
        <input id="pArea" required value="${esc(me.client.area)}" placeholder="المنطقة التي سيُبنى فيها المشروع">
        <label for="pPlot">رقم القطعة (اختياري)</label>
        <input id="pPlot" placeholder="مثلاً: 12/345 حي الزبيدية">
        <label for="pLandArea">مساحة الأرض بالمتر المربع (اختياري)</label>
        <input id="pLandArea" type="number" min="1" step="any">
        <label for="pClient">اسم العميل</label>
        <input id="pClient" required value="${esc(me.name)}">
        <label for="pBudget">ميزانية العميل (د.ع)</label>
        <input id="pBudget" type="number" min="1" step="1" required placeholder="أدخل الميزانية">
        <div class="modal-actions">
          <button type="submit" class="primary-btn">حفظ المشروع</button>
          <button type="button" class="ghost-btn" id="pCancel">إلغاء</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(overlay);
  $('pName').focus();
  const close = () => overlay.remove();
  $('pCancel').onclick = close;
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  $('projectForm').onsubmit = e => {
    e.preventDefault();
    allProjects.push({
      ownerId: me.id, engineerId: null, id: uid(), name: $('pName').value.trim(), type: $('pType').value, governorate: $('pGov').value, area: $('pArea').value.trim(),
      plot: $('pPlot').value.trim(), landArea: Number($('pLandArea').value) || 0, client: $('pClient').value.trim(),
      budget: Number($('pBudget').value), expenses: [], materials: []
    });
    save(); close(); renderAll(); toast('تم إنشاء المشروع');
  };
}

function deleteProject(id) {
  if (!confirm('هل تريد حذف هذا المشروع وكل بياناته؟')) return;
  allProjects = allProjects.filter(p => p.id !== id);
  save(); renderAll();
}

function renderProjects() {
  const box = $('projectsList');
  if (!visible().length) {
    box.innerHTML = '<div class="empty">لا توجد مشاريع حالياً. ابدأ بإنشاء مشروعك الأول في بُنيان.</div>';
    return;
  }
  box.innerHTML = visible().map(p => {
    const spent = sumExp(p);
    const pct = p.budget ? Math.round((spent / p.budget) * 100) : 0;
    return `<div class="project-card">
      <h3>${esc(p.name)}</h3>
      <div class="meta">${esc(p.type || 'مشروع')} - العميل: ${esc(p.client)}</div>
      <div class="row"><span>الموقع</span><strong>${esc([p.governorate, p.area].filter(Boolean).join(' - ') || '-')}</strong></div>
      <div class="row"><span>القطعة / المساحة</span><strong>${esc(p.plot || '-')} / ${p.landArea ? num(p.landArea) + ' م²' : '-'}</strong></div>
      <div class="row"><span>هاتف العميل</span><strong dir="ltr">${esc(ownerOf(p).phone || '-')}</strong></div>
      <div class="row"><span>الخريطة المعتمدة</span><strong>${esc((PLANS.find(x => x.id === p.plan) || {}).name || 'لم تُعتمد')}</strong></div>
      <div class="row"><span>المهندس المسؤول</span><strong>${esc((users.find(u => u.id === p.engineerId) || {}).name || 'لم يُسند بعد')}</strong></div>
      <div class="row"><span>الميزانية</span><strong>${fmt(p.budget)}</strong></div>
      <div class="row"><span>المصروف</span><strong>${fmt(spent)}</strong></div>
      <div class="row"><span>المواد (تقديري)</span><strong>${fmt(sumMat(p))}</strong></div>
      <div class="row"><span>نسبة الإكتمال</span><strong>${completion(p)}%</strong></div>
      <div class="progress card-progress done"><div data-width="${completion(p)}"></div></div>
      <div class="row"><span>استهلاك الميزانية</span><strong>${pct}%</strong></div>
      <div class="progress card-progress"><div class="${pct > 100 ? 'over' : ''}" data-width="${Math.min(pct, 100)}"></div></div>
      <button class="ghost-btn small" data-client="${p.id}">تفاصيل العميل</button>
      ${me.role === 'client' ? `<button class="delete-btn" data-delete-project="${p.id}">حذف المشروع</button>` : ''}
    </div>`;
  }).join('');
  box.querySelectorAll('[data-width]').forEach(el => (el.style.width = el.dataset.width + '%'));
}

function renderDashboard() {
  const h = document.querySelectorAll('#dashboardPage .stat-card h3');
  h[0].textContent = visible().length;
  h[1].textContent = fmt(visible().reduce((s, p) => s + sumExp(p), 0));
  h[2].textContent = visible().reduce((s, p) => s + p.materials.length, 0);
  h[3].textContent = visible().reduce((s, p) => s + (p.reports || []).length, 0);
}

/* ---------- قوائم اختيار المشروع ---------- */
function fillSelect(sel) {
  const old = sel.value;
  sel.innerHTML = '<option value="">اختر مشروعاً</option>' +
    visible().map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('') + defaultGroup();
  sel.value = visible().some(p => p.id === old) ? old : '';
}
const getProject = id => visible().find(p => p.id === id);

/* ---------- التكاليف ---------- */
function renderExpenses() {
  fillSelect($('expenseProject'));
  const p = getProject($('expenseProject').value);
  const spent = p ? sumExp(p) : 0;
  const budget = p ? p.budget : 0;
  const pct = budget ? Math.round((spent / budget) * 100) : 0;

  $('totalBudget').textContent = fmt(budget);
  $('totalExpenses').textContent = fmt(spent);
  $('remainingBudget').textContent = fmt(budget - spent);
  $('budgetPercentage').textContent = pct + '%';
  $('budgetProgressText').textContent = pct + '%';

  const bar = $('budgetProgressBar');
  bar.style.width = Math.min(pct, 100) + '%';
  bar.style.background = pct > 100 ? 'var(--danger)' : pct >= 80 ? 'var(--amber)' : 'var(--ok)';
  const alert = $('budgetAlert');
  alert.textContent = !p ? '' : pct > 100 ? 'تنبيه: تم تجاوز ميزانية العميل.' :
    pct >= 80 ? 'تنبيه: اقتربت المصروفات من حد الميزانية.' : 'الميزانية ضمن الحدود الآمنة.';
  alert.style.color = pct > 100 ? 'var(--danger)' : pct >= 80 ? 'var(--amber-dark)' : 'var(--ok)';

  $('expensesList').innerHTML = p && p.expenses.length
    ? p.expenses.map(e => `<tr><td>${esc(e.name)}</td><td>${fmt(e.amount)}</td><td>${esc(e.date)}</td>
        <td><button class="delete-btn" data-delete-expense="${e.id}">حذف</button></td></tr>`).join('')
    : '<tr><td colspan="4">لا توجد مصروفات حالياً</td></tr>';
}

$('expenseProject').addEventListener('change', renderExpenses);
$('expenseForm').addEventListener('submit', e => {
  e.preventDefault();
  const p = getProject($('expenseProject').value);
  if (!p) return alert('اختر المشروع أولاً.');
  p.expenses.push({ id: uid(), name: $('expenseName').value.trim(), amount: Number($('expenseAmount').value), date: $('expenseDate').value });
  save(); e.target.reset(); renderAll(); toast('تم تسجيل المصروف');
});
function deleteExpense(id) {
  const p = getProject($('expenseProject').value);
  p.expenses = p.expenses.filter(x => x.id !== id);
  save(); renderAll();
}

/* ---------- المواد (مع شركات التوريد المعتمدة) ---------- */
const STATUS = { draft: 'لم يُطلب', requested: 'قيد التجهيز', delivered: 'تم التجهيز' };
const suppliers = () => users.filter(u => u.role === 'supplier');
let matList = CATALOG;

function fillSuppliers() {
  const sel = $('materialSupplier'), old = sel.value;
  sel.innerHTML = '<option value="">بدون شركة (إدخال يدوي)</option>' +
    suppliers().map(u => `<option value="${u.id}">${esc(u.name)} - اتفاقية ${esc(u.agreement)}</option>`).join('');
  sel.value = suppliers().some(u => u.id === old) ? old : '';
  fillMaterialNames();
}
function fillMaterialNames() {
  const sup = users.find(u => u.id === $('materialSupplier').value);
  matList = sup ? sup.catalog : CATALOG;
  $('materialName').innerHTML = '<option value="">اختر المادة</option>' +
    matList.map((m, i) => `<option value="${i}">${esc(m.name)}</option>`).join('');
  $('materialUnit').value = ''; $('materialPrice').value = ''; updateSingleTotal();
}
function updateSingleTotal() {
  $('singleMaterialTotal').textContent = fmt($('materialQty').value * $('materialPrice').value);
}
$('materialSupplier').addEventListener('change', fillMaterialNames);
$('materialName').addEventListener('change', () => {
  const m = matList[$('materialName').value];
  $('materialUnit').value = m ? m.unit : '';
  $('materialPrice').value = m ? m.price : '';
  updateSingleTotal();
});
$('materialQty').addEventListener('input', updateSingleTotal);
$('materialPrice').addEventListener('input', updateSingleTotal);
$('materialProject').addEventListener('change', renderMaterials);

$('materialForm').addEventListener('submit', e => {
  e.preventDefault();
  const p = getProject($('materialProject').value);
  if (!p) return alert('اختر المشروع أولاً.');
  const m = matList[$('materialName').value];
  p.materials.push({
    id: uid(), name: m.name, unit: m.unit, qty: Number($('materialQty').value),
    price: Number($('materialPrice').value), supplierId: $('materialSupplier').value || null, status: 'draft'
  });
  save(); e.target.reset(); renderAll(); toast('تمت إضافة المادة');
});
function deleteMaterial(id) {
  const p = getProject($('materialProject').value);
  p.materials = p.materials.filter(x => x.id !== id);
  save(); renderAll();
}
function setStatus(id, status, msg) {
  allProjects.forEach(p => p.materials.forEach(m => { if (m.id === id) m.status = status; }));
  save(); renderAll(); toast(msg);
}

function renderMaterials() {
  fillSelect($('materialProject'));
  fillSuppliers();
  const p = getProject($('materialProject').value);
  const list = p ? p.materials : [];
  $('materialCount').textContent = list.length;
  $('materialQuantity').textContent = num(list.reduce((s, m) => s + m.qty, 0));
  $('materialTotal').textContent = fmt(p ? sumMat(p) : 0);
  $('materialsList').innerHTML = list.length ? list.map(m => {
    const sup = users.find(u => u.id === m.supplierId);
    const st = m.status || 'draft';
    const order = sup && st === 'draft' ? `<button class="primary-btn small" data-order="${m.id}">طلب تجهيز</button> ` : '';
    return `<tr><td>${esc(m.name)}</td><td>${num(m.qty)}</td><td>${esc(m.unit)}</td>
      <td>${fmt(m.price)}</td><td>${fmt(m.qty * m.price)}</td><td>${sup ? esc(sup.name) : '-'}</td><td>${STATUS[st]}</td>
      <td>${order}<button class="delete-btn" data-delete-material="${m.id}">حذف</button></td></tr>`;
  }).join('') : '<tr><td colspan="8">لا توجد مواد مسجلة حالياً.</td></tr>';
}

/* ---------- شركات التوريد: القائمة والطلبات ---------- */
$('catalogForm').addEventListener('submit', e => {
  e.preventDefault();
  me.catalog.push({ name: $('catName').value.trim(), unit: $('catUnit').value.trim(), price: Number($('catPrice').value) });
  saveUsers(); e.target.reset(); renderAll(); toast('تمت إضافة المادة');
});
function renderSupplier() {
  if (!me || me.role !== 'supplier') return;
  $('catalogList').innerHTML = me.catalog.length ? me.catalog.map((m, i) => `<tr><td>${esc(m.name)}</td><td>${esc(m.unit)}</td>
    <td>${fmt(m.price)}</td><td><button class="delete-btn" data-del-cat="${i}">حذف</button></td></tr>`).join('')
    : '<tr><td colspan="4">لم تضف أي مادة بعد.</td></tr>';
  const orders = [];
  allProjects.forEach(p => p.materials.forEach(m => { if (m.supplierId === me.id && m.status && m.status !== 'draft') orders.push({ p, m }); }));
  $('ordersList').innerHTML = orders.length ? orders.map(({ p, m }) => `<tr><td>${esc(p.name)}</td><td>${esc(p.type || '')}</td>
    <td>${esc(m.name)}</td><td>${num(m.qty)} ${esc(m.unit)}</td><td>${fmt(m.qty * m.price)}</td><td>${STATUS[m.status]}</td>
    <td>${m.status === 'requested' ? `<button class="primary-btn small" data-deliver="${m.id}">تم التجهيز</button>` : '✓'}</td></tr>`).join('')
    : '<tr><td colspan="7">لا توجد طلبات حالياً.</td></tr>';
}

/* ---------- مراحل التنفيذ ونسبة الإكتمال ---------- */
const STAGES = [['تجهيز الموقع', 5], ['الأساسات', 15], ['الهيكل الإنشائي', 30], ['البناء والجدران', 15], ['التمديدات (كهرباء وماء)', 15], ['التشطيبات', 20]];
const stagesOf = p => p.stages || (p.stages = STAGES.map(([name, weight]) => ({ name, weight, progress: 0 })));
const completion = p => {
  const st = stagesOf(p), w = st.reduce((s, x) => s + x.weight, 0);
  return Math.round(st.reduce((s, x) => s + x.progress * x.weight, 0) / w);
};
function renderStages() {
  fillSelect($('stageProject'));
  const p = getProject($('stageProject').value);
  const c = p ? completion(p) : 0;
  $('stageCompletion').textContent = c + '%';
  $('stageBar').style.width = c + '%';
  const canEdit = me && me.role === 'engineer';
  $('stagesList').innerHTML = p ? stagesOf(p).map((s, i) => `<div class="stage-row">
    <div><strong>${esc(s.name)}</strong> <small>(وزن ${s.weight}%)</small></div>
    <input type="range" min="0" max="100" step="5" value="${s.progress}" data-stage="${i}" ${canEdit ? '' : 'disabled'}>
    <span>${s.progress}%</span></div>`).join('') : '<div class="empty">اختر مشروعاً لعرض مراحله.</div>';
}
$('stageProject').addEventListener('change', renderStages);
$('stagesList').addEventListener('input', e => { if (e.target.dataset.stage !== undefined) e.target.nextElementSibling.textContent = e.target.value + '%'; });
$('stagesList').addEventListener('change', e => {
  if (e.target.dataset.stage === undefined) return;
  stagesOf(getProject($('stageProject').value))[e.target.dataset.stage].progress = Number(e.target.value);
  save(); renderAll();
});

/* ---------- الخريطة: التحقق من التجاوز ---------- */
let map, layerGroup, drawMode = null, tempPts = [], tempLayer;
const geoOf = p => p.geo || (p.geo = { land: null, building: null, setback: 3, ratio: 60 });

function initMap() {
  if (map || typeof L === 'undefined') return;
  map = L.map('map').setView([32.5128, 45.8182], 15);
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri' });
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
  sat.addTo(map);
  L.control.layers({ 'صورة جوية': sat, 'خريطة': osm }).addTo(map);
  layerGroup = L.layerGroup().addTo(map);
  map.on('click', e => {
    if (!drawMode) return;
    tempPts.push([e.latlng.lat, e.latlng.lng]);
    if (tempLayer) map.removeLayer(tempLayer);
    tempLayer = L.polyline(tempPts, { color: drawMode === 'land' ? '#2a7de1' : '#f0a500', dashArray: '4' }).addTo(map);
  });
}
function resetDraw() { drawMode = null; tempPts = []; if (tempLayer && map) map.removeLayer(tempLayer); tempLayer = null; }

function checkGeo(g) {
  if (!g.land) return { msgs: [['warn', 'ارسم حدود الأرض أولاً.']] };
  const poly = pts => turf.polygon([[...pts, pts[0]].map(([la, ln]) => [ln, la])]);
  const land = poly(g.land), landA = turf.area(land);
  let allowed = null;
  try { allowed = g.setback > 0 ? turf.buffer(land, -g.setback, { units: 'meters' }) : land; } catch (e) { /* ignore */ }
  const msgs = [['info', `مساحة الأرض: ${num(Math.round(landA))} م²`]];
  msgs.push(allowed ? ['info', `المساحة المسموح البناء ضمنها بعد الارتدادات: ${num(Math.round(turf.area(allowed)))} م²`]
                    : ['bad', 'الارتداد أكبر من أبعاد الأرض، لا توجد مساحة مسموحة للبناء.']);
  if (!g.building) { msgs.push(['warn', 'ارسم مخطط البناء لفحصه.']); return { msgs, allowed }; }
  const b = poly(g.building), bA = turf.area(b);
  let ok = true;
  const out = turf.difference(b, land);
  if (out && turf.area(out) > 0.5) { ok = false; msgs.push(['bad', `تجاوز: ${num(Math.round(turf.area(out)))} م² من البناء خارج حدود الأرض.`]); }
  const inner = turf.intersect(b, land);
  const sb = inner ? (allowed ? turf.difference(inner, allowed) : inner) : null;
  if (sb && turf.area(sb) > 0.5) { ok = false; msgs.push(['bad', `تجاوز على الارتداد: ${num(Math.round(turf.area(sb)))} م² داخل المسافة غير المسموح البناء فيها.`]); }
  const pct = (bA / landA) * 100;
  if (pct > g.ratio) { ok = false; msgs.push(['bad', `تجاوز نسبة البناء: ${pct.toFixed(1)}% والمسموح ${g.ratio}%.`]); }
  else msgs.push(['info', `نسبة البناء: ${pct.toFixed(1)}% (المسموح ${g.ratio}%)`]);
  msgs.push(ok ? ['good', '✓ المخطط ضمن المساحات المسموح البناء فيها.'] : ['bad', '✗ يوجد تجاوز، راجع المخطط.']);
  return { msgs, allowed, ok };
}

function renderMap(fit) {
  if ($('mapPage').hidden) return;
  initMap();
  fillSelect($('mapProject'));
  const p = getProject($('mapProject').value), out = $('mapResult');
  if (typeof L === 'undefined' || typeof turf === 'undefined') { out.textContent = 'الخريطة تحتاج إلى اتصال بالإنترنت لتحميل المكتبات.'; return; }
  layerGroup.clearLayers();
  if (!p) { out.textContent = 'اختر مشروعاً.'; return; }
  const g = geoOf(p);
  $('mapSetback').value = g.setback; $('mapRatio').value = g.ratio;
  let res;
  try { res = checkGeo(g); } catch (e) { res = { msgs: [['bad', 'تعذّر فحص الشكل المرسوم، أعد رسمه بنقاط أوضح.']] }; }
  if (g.land) L.polygon(g.land, { color: '#2a7de1', weight: 3, fillOpacity: .08 }).addTo(layerGroup);
  if (res.allowed) L.geoJSON(res.allowed, { style: { color: '#2e8b57', dashArray: '6', fillOpacity: .12 } }).addTo(layerGroup);
  if (g.building) L.polygon(g.building, { color: res.ok ? '#2e8b57' : '#c0392b', fillOpacity: .4 }).addTo(layerGroup);
  if (fit && g.land) map.fitBounds(L.polygon(g.land).getBounds());
  out.innerHTML = res.msgs.map(([k, t]) => `<p class="res-${k}">${t}</p>`).join('');
}

function startDraw(mode) {
  if (!getProject($('mapProject').value)) return alert('اختر المشروع أولاً.');
  resetDraw(); drawMode = mode;
  toast(mode === 'land' ? 'اضغط على الخريطة لتحديد زوايا الأرض' : 'اضغط على الخريطة لتحديد زوايا البناء');
}
$('finishDraw').addEventListener('click', () => {
  const p = getProject($('mapProject').value);
  if (!p || !drawMode) return alert('ابدأ الرسم أولاً.');
  if (tempPts.length < 3) return alert('الشكل يحتاج 3 نقاط على الأقل.');
  geoOf(p)[drawMode] = tempPts; resetDraw(); save(); renderMap();
});
$('clearGeo').addEventListener('click', () => {
  const p = getProject($('mapProject').value);
  if (!p || !confirm('مسح رسم الأرض والبناء لهذا المشروع؟')) return;
  p.geo = null; resetDraw(); save(); renderMap();
});
$('mapProject').addEventListener('change', () => { resetDraw(); renderMap(true); });
['mapSetback', 'mapRatio'].forEach(id => $(id).addEventListener('change', () => {
  const p = getProject($('mapProject').value);
  if (!p) return;
  const g = geoOf(p);
  g.setback = Math.max(0, Number($('mapSetback').value) || 0);
  g.ratio = Math.min(100, Math.max(1, Number($('mapRatio').value) || 60));
  save(); renderMap();
}));

/* ---------- ربط الأحداث (بدل onclick داخل HTML) ---------- */
document.querySelectorAll('.add-project-btn').forEach(b => b.addEventListener('click', addProject));
document.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.deleteProject) deleteProject(t.dataset.deleteProject);
  if (t.dataset.deleteExpense) deleteExpense(t.dataset.deleteExpense);
  if (t.dataset.deleteMaterial) deleteMaterial(t.dataset.deleteMaterial);
  if (t.dataset.cv) showCV(t.dataset.cv);
  if (t.dataset.client) showClient(t.dataset.client);
  if (t.dataset.choosePlan) choosePlan(t.dataset.choosePlan);
  if (t.dataset.view3d) show3D(PLANS.find(x => x.id === t.dataset.view3d));
  if (t.dataset.deleteReport) deleteReport(t.dataset.deleteReport);
  if (t.dataset.order) setStatus(t.dataset.order, 'requested', 'تم إرسال طلب التجهيز للشركة');
  if (t.dataset.deliver) setStatus(t.dataset.deliver, 'delivered', 'تم تسجيل التجهيز');
  if (t.dataset.delCat) { me.catalog.splice(Number(t.dataset.delCat), 1); saveUsers(); renderAll(); }
  if (t.dataset.draw) startDraw(t.dataset.draw);
});

/* ---------- تشغيل ---------- */
function renderAll() {
  renderProjects(); renderDashboard(); renderExpenses(); renderMaterials(); renderEngineers(); renderStages(); renderSupplier(); renderMap(); renderPlans(); renderReports();
}
$('expenseDate').valueAsDate = new Date();

/* ---------- تسجيل الدخول والحسابات ---------- */
const hash = async t => {
  try {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  } catch (e) { return btoa(unescape(encodeURIComponent(t))); }
};
const setErr = m => ($('authError').textContent = m || '');

document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
  $('loginForm').hidden = t.dataset.tab !== 'login';
  $('registerForm').hidden = t.dataset.tab !== 'register';
  setErr();
}));

$('regRole').addEventListener('change', () => ($('regAgreementWrap').hidden = $('regRole').value !== 'supplier'));
$('registerForm').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('regEmail').value.trim().toLowerCase();
  if (users.some(u => u.email === email)) return setErr('هذا البريد مسجّل مسبقاً.');
  if ($('regRole').value === 'supplier' && !$('regAgreement').value.trim()) return setErr('أدخل رقم الاتفاقية مع المنصة.');
  const u = {
    agreement: $('regAgreement').value.trim(), catalog: [], phone: $('regPhone').value.trim(),
    client: { phone2: '', governorate: '', area: '', address: '' },
    id: uid(), role: $('regRole').value, name: $('regName').value.trim(), email,
    pass: await hash($('regPass').value),
    cv: { title: '', city: '', years: '', phone: $('regPhone').value.trim(), bio: '', skills: '', works: '' }
  };
  users.push(u); saveUsers(); e.target.reset(); login(u);
});

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const h = await hash($('loginPass').value);
  const email = $('loginEmail').value.trim().toLowerCase();
  const u = users.find(x => x.email === email && x.pass === h);
  if (!u) return setErr('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  e.target.reset(); login(u);
});

function login(u) { me = u; localStorage.setItem(SESSION, u.id); setErr(); enter(); }
function logout() { me = null; localStorage.removeItem(SESSION); enter(); }
$('logoutBtn').addEventListener('click', logout);

function enter() {
  $('authScreen').hidden = !!me;
  $('appLayout').hidden = !me;
  if (!me) return;
  if (me.role === 'client' && !me.client) me.client = { phone2: '', governorate: '', area: '', address: '' };
  document.querySelectorAll('[data-role]').forEach(el => (el.hidden = !el.dataset.role.split(' ').includes(me.role)));
  setBadge();
  showPage(me.role === 'supplier' ? 'catalog' : 'dashboard');
}

/* ---------- السيرة الذاتية (للمهندس) ---------- */
const CV_FIELDS = [['cvTitle', 'title'], ['cvCity', 'city'], ['cvYears', 'years'], ['cvPhone', 'phone'], ['cvBio', 'bio'], ['cvSkills', 'skills'], ['cvWorks', 'works']];
function fillProfile() { CV_FIELDS.forEach(([id, k]) => ($(id).value = me.cv[k] || '')); }
$('cvForm').addEventListener('submit', e => {
  e.preventDefault();
  CV_FIELDS.forEach(([id, k]) => (me.cv[k] = $(id).value.trim()));
  saveUsers(); toast('تم حفظ السيرة الذاتية');
});

/* ---------- المهندسون (للعميل) ---------- */
function renderEngineers() {
  if (!me || me.role !== 'client') return;
  const q = $('engineerSearch').value.trim().toLowerCase();
  const list = users.filter(u => u.role === 'engineer' &&
    (u.name + ' ' + u.cv.title + ' ' + u.cv.city + ' ' + u.cv.skills).toLowerCase().includes(q));
  $('engineersList').innerHTML = list.length ? list.map(u => `<div class="project-card">
      <h3>${esc(u.name)}</h3>
      <div class="meta">${esc(u.cv.title || 'لم يضف التخصص بعد')}${u.cv.city ? ' - ' + esc(u.cv.city) : ''}</div>
      <div class="row"><span>سنوات الخبرة</span><strong>${esc(u.cv.years || '-')}</strong></div>
      <button class="primary-btn" data-cv="${u.id}">عرض السيرة الذاتية</button>
    </div>`).join('') : '<div class="empty">لا يوجد مهندسون مطابقون.</div>';
}
$('engineerSearch').addEventListener('input', renderEngineers);

function showCV(id) {
  const u = users.find(x => x.id === id);
  if (!u) return;
  const c = u.cv;
  const chips = c.skills.split(/[,،]/).map(x => x.trim()).filter(Boolean).map(x => `<span class="chip">${esc(x)}</span>`).join('');
  const works = c.works.split('\n').map(x => x.trim()).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('');
  const free = visible().filter(p => !p.engineerId);
  const assign = free.length
    ? `<label for="assignProject">تسليم مشروع لهذا المهندس</label>
       <select id="assignProject">${free.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>
       <div class="modal-actions"><button class="primary-btn" id="assignBtn">تسليم المشروع</button><button class="ghost-btn" id="cvClose">إغلاق</button></div>`
    : `<p class="meta">لا توجد مشاريع غير مُسندة. أنشئ مشروعاً أولاً من صفحة المشاريع.</p>
       <div class="modal-actions"><button class="ghost-btn" id="cvClose">إغلاق</button></div>`;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal cv" role="dialog" aria-modal="true">
    <h3>${esc(u.name)}</h3>
    <div class="meta">${esc(c.title || 'لم يضف التخصص بعد')}${c.city ? ' - ' + esc(c.city) : ''}</div>
    <div class="row"><span>سنوات الخبرة:</span> <strong>${esc(c.years || '-')}</strong></div>
    <div class="row"><span>التواصل:</span> <strong>${esc(c.phone || '-')}</strong></div>
    <p>${esc(c.bio || '')}</p>
    <div class="chips">${chips}</div>
    ${works ? `<strong>الأعمال السابقة</strong><ul class="cv-works">${works}</ul>` : ''}
    ${assign}</div>`;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  $('cvClose').onclick = close;
  if ($('assignBtn')) $('assignBtn').onclick = () => {
    const p = allProjects.find(x => x.id === $('assignProject').value);
    p.engineerId = u.id;
    save(); close(); renderAll(); toast('تم تسليم المشروع للمهندس ' + u.name);
  };
}

/* ---------- بيانات العميل ---------- */
const GOVS = ['بغداد', 'البصرة', 'نينوى', 'أربيل', 'السليمانية', 'دهوك', 'كركوك', 'الأنبار', 'ديالى', 'صلاح الدين',
  'بابل', 'كربلاء', 'النجف', 'القادسية', 'المثنى', 'ذي قار', 'ميسان', 'واسط'];
const govOptions = sel => GOVS.map(g => `<option${g === sel ? ' selected' : ''}>${g}</option>`).join('');
const ownerOf = p => users.find(u => u.id === p.ownerId) || {};
function setBadge() {
  $('userBadge').textContent = '👤 ' + me.name + ({ engineer: ' (مهندس)', client: ' (عميل)', supplier: ' (شركة توريد)' }[me.role]);
}
function fillClientProfile() {
  const c = me.client;
  $('cName').value = me.name; $('cPhone').value = me.phone || ''; $('cPhone2').value = c.phone2;
  $('cGov').innerHTML = '<option value="">اختر المحافظة</option>' + govOptions(c.governorate);
  $('cArea').value = c.area; $('cAddr').value = c.address;
}
$('clientForm').addEventListener('submit', e => {
  e.preventDefault();
  me.name = $('cName').value.trim(); me.phone = $('cPhone').value.trim();
  Object.assign(me.client, { phone2: $('cPhone2').value.trim(), governorate: $('cGov').value, area: $('cArea').value.trim(), address: $('cAddr').value.trim() });
  saveUsers(); setBadge(); toast('تم حفظ بياناتك');
});
function showClient(pid) {
  const p = allProjects.find(x => x.id === pid);
  if (!p) return;
  const o = ownerOf(p), c = o.client || {};
  const rows = [['الاسم', p.client || o.name], ['البريد الإلكتروني', o.email], ['رقم الهاتف', o.phone], ['هاتف آخر', c.phone2],
    ['المحافظة', p.governorate], ['القضاء / المنطقة', p.area], ['العنوان التفصيلي', c.address],
    ['رقم القطعة', p.plot], ['مساحة الأرض', p.landArea ? num(p.landArea) + ' م²' : ''], ['نوع المشروع', p.type]];
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h3>تفاصيل العميل</h3>
    ${rows.map(([k, v]) => `<div class="row"><span>${k}:</span> <strong dir="auto">${esc(v || '-')}</strong></div>`).join('')}
    <div class="modal-actions"><button class="ghost-btn" id="clientClose">إغلاق</button></div></div>`;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  $('clientClose').onclick = close;
}

/* ---------- الخرائط (المخططات) والتصميم 3D ---------- */
// مخططات نموذجية: [اسم الغرفة، x، y، العرض، الطول] بالمتر
const PLANS = [
  { id: 'h1', type: 'بيت سكني', name: 'بيت 150 م² - غرفتا نوم', w: 10, d: 15, floors: 1, fh: 3, rooms: [['مجلس', 0, 0, 5, 4], ['مطبخ', 5, 0, 5, 4], ['صالة', 0, 4, 10, 5], ['غرفة نوم 1', 0, 9, 5, 6], ['غرفة نوم 2', 5, 9, 5, 4], ['حمام', 5, 13, 5, 2]] },
  { id: 'h2', type: 'بيت سكني', name: 'بيت 192 م² - ثلاث غرف', w: 12, d: 16, floors: 1, fh: 3, rooms: [['مجلس', 0, 0, 6, 4], ['مطبخ', 6, 0, 6, 4], ['صالة', 0, 4, 12, 5], ['نوم رئيسية', 0, 9, 4, 7], ['نوم 2', 4, 9, 4, 4], ['نوم 3', 8, 9, 4, 4], ['حمام', 4, 13, 4, 3], ['حمام 2', 8, 13, 4, 3]] },
  { id: 'h3', type: 'بيت سكني', name: 'بيت طابقين - 240 م² بناء', w: 10, d: 12, floors: 2, fh: 3, rooms: [['مجلس', 0, 0, 5, 4], ['مطبخ', 5, 0, 5, 4], ['صالة', 0, 4, 10, 4], ['درج', 0, 8, 3, 4], ['غرفة نوم', 3, 8, 4, 4], ['حمام', 7, 8, 3, 4]] },
  { id: 'b1', type: 'عمارة سكنية', name: 'عمارة 4 طوابق - شقتان بكل طابق', w: 16, d: 14, floors: 4, fh: 3, rooms: [['شقة أ - صالة ومطبخ', 0, 0, 7, 6], ['شقة أ - غرف نوم', 0, 6, 7, 8], ['الدرج والمصعد', 7, 0, 2, 14], ['شقة ب - صالة ومطبخ', 9, 0, 7, 6], ['شقة ب - غرف نوم', 9, 6, 7, 8]] },
  { id: 's1', type: 'مدرسة', name: 'مدرسة 6 صفوف - طابقان', w: 30, d: 20, floors: 2, fh: 3.5, rooms: [['صف 1', 0, 0, 5, 8], ['صف 2', 5, 0, 5, 8], ['صف 3', 10, 0, 5, 8], ['صف 4', 15, 0, 5, 8], ['صف 5', 20, 0, 5, 8], ['صف 6', 25, 0, 5, 8], ['ممر', 0, 8, 30, 3], ['الإدارة', 0, 11, 10, 9], ['غرفة المعلمين', 10, 11, 10, 9], ['مختبر', 20, 11, 10, 9]] },
  { id: 'hs1', type: 'مستشفى', name: 'مستشفى صغير - طابقان', w: 30, d: 24, floors: 2, fh: 4, rooms: [['الاستقبال', 0, 0, 10, 8], ['الطوارئ', 10, 0, 10, 8], ['العيادات', 20, 0, 10, 8], ['ممر', 0, 8, 30, 3], ['العمليات', 0, 11, 10, 13], ['الردهات', 10, 11, 10, 13], ['المختبر والأشعة', 20, 11, 10, 13]] },
  { id: 'c1', type: 'مجمع تجاري', name: 'مجمع تجاري - طابقان', w: 24, d: 20, floors: 2, fh: 4, rooms: [['محل 1', 0, 0, 6, 8], ['محل 2', 6, 0, 6, 8], ['محل 3', 12, 0, 6, 8], ['محل 4', 18, 0, 6, 8], ['ممر', 0, 8, 24, 4], ['مطاعم', 0, 12, 12, 8], ['مكاتب', 12, 12, 12, 8]] },
  { id: 'm1', type: 'مسجد', name: 'مسجد متوسط', w: 20, d: 20, floors: 1, fh: 6, rooms: [['قاعة الصلاة', 0, 0, 20, 14], ['صحن', 0, 14, 12, 6], ['أماكن الوضوء', 12, 14, 8, 6]] },
  { id: 'f1', type: 'معمل / مخزن', name: 'معمل / مخزن 600 م²', w: 20, d: 30, floors: 1, fh: 5, rooms: [['قاعة الإنتاج', 0, 0, 20, 22], ['المخزن', 0, 22, 12, 8], ['المكاتب', 12, 22, 8, 8]] },
  { id: 'k1', type: 'روضة أطفال', name: 'روضة أطفال - 3 صفوف', w: 18, d: 14, floors: 1, fh: 3.2, rooms: [['صف 1', 0, 0, 6, 6], ['صف 2', 6, 0, 6, 6], ['صف 3', 12, 0, 6, 6], ['قاعة نشاط', 0, 6, 18, 4], ['الإدارة', 0, 10, 9, 4], ['الحمامات', 9, 10, 9, 4]] },
  { id: 'cl1', type: 'مركز صحي', name: 'مركز صحي أولي', w: 20, d: 14, floors: 1, fh: 3.5, rooms: [['الاستقبال', 0, 0, 8, 6], ['غرفة الفحص 1', 8, 0, 6, 6], ['غرفة الفحص 2', 14, 0, 6, 6], ['ممر', 0, 6, 20, 2], ['صيدلية', 0, 8, 7, 6], ['مختبر', 7, 8, 7, 6], ['غرفة الطبيب', 14, 8, 6, 6]] },
  { id: 'ht1', type: 'فندق', name: 'فندق صغير - 3 طوابق', w: 20, d: 16, floors: 3, fh: 3.2, rooms: [['الاستقبال والردهة', 0, 0, 20, 6], ['غرفة 1', 0, 6, 5, 5], ['غرفة 2', 5, 6, 5, 5], ['غرفة 3', 10, 6, 5, 5], ['غرفة 4', 15, 6, 5, 5], ['ممر', 0, 11, 20, 2], ['المطعم', 0, 13, 12, 3], ['خدمات', 12, 13, 8, 3]] },
  { id: 'r1', type: 'مطعم / كافتيريا', name: 'مطعم / كافتيريا', w: 16, d: 12, floors: 1, fh: 4, rooms: [['صالة الطعام', 0, 0, 16, 7], ['المطبخ', 0, 7, 8, 5], ['المخزن', 8, 7, 4, 5], ['الحمامات', 12, 7, 4, 5]] }
];
const PROJECT_TYPES = ['بيت سكني', 'عمارة سكنية', 'مدرسة', 'روضة أطفال', 'مستشفى', 'مركز صحي', 'مجمع تجاري', 'مطعم / كافتيريا', 'فندق', 'مسجد', 'معمل / مخزن', 'أخرى'];
const roomColor = n => /حمام|وضوء/.test(n) ? '#cfe3ee' : /مطبخ|مطاعم/.test(n) ? '#f7e1b5' : /نوم|صف|ردهات|غرفة/.test(n) ? '#e4ecd8' : /ممر|درج/.test(n) ? '#e8e8e8' : '#f6f1e3';
const planSVG = pl => {
  const fs = Math.max(0.55, Math.min(1.1, pl.w / 18));
  return `<svg class="plan-svg" viewBox="-0.6 -0.6 ${pl.w + 1.2} ${pl.d + 1.2}" role="img" aria-label="مخطط ${esc(pl.name)}">` +
    pl.rooms.map(([n, x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${roomColor(n)}" stroke="#24363f" stroke-width="0.15"/><text x="${x + w / 2}" y="${y + h / 2}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" fill="#1d2b33">${n}</text>`).join('') + '</svg>';
};

// كميات تقديرية لكل م² من مساحة البناء
const BOQ_RATES = [['إسمنت', 8], ['حديد تسليح', 0.045], ['رمل', 0.5], ['حصى', 0.4], ['طابوق', 0.07], ['كاشي', 0.9], ['صبغ', 0.08]];
const EXTRA_RATES = {
  fence: p => [['طابوق', 2 * (p.w + p.d + 12) * 2.2 * 0.055], ['إسمنت', 2 * (p.w + p.d + 12) * 0.6]],
  garage: () => [['إسمنت', 60], ['حديد تسليح', 0.5], ['حصى', 8], ['رمل', 6]],
  pool: () => [['إسمنت', 100], ['حديد تسليح', 0.8], ['كاشي', 90], ['رمل', 12], ['حصى', 10]],
  garden: () => [['رمل', 10]],
  balcony: p => p.floors > 1 ? [['إسمنت', 20 * (p.floors - 1)], ['حديد تسليح', 0.3 * (p.floors - 1)]] : [],
  terrace: p => [['كاشي', p.w * p.d * 0.4], ['إسمنت', 15]]
};
const boq = (pl, dz = {}) => {
  const q = {};
  BOQ_RATES.forEach(([n, r]) => (q[n] = pl.w * pl.d * pl.floors * r));
  Object.keys(EXTRA_RATES).forEach(k => dz[k] && EXTRA_RATES[k](pl).forEach(([n, v]) => (q[n] = (q[n] || 0) + v)));
  return Object.entries(q).map(([name, v]) => {
    const c = CATALOG.find(x => x.name === name);
    return { name, unit: c.unit, price: c.price, qty: Math.round(v * 100) / 100 };
  });
};

function renderPlans() {
  if ($('plansPage').hidden) return;
  fillSelect($('planProject'));
  const p = getProject($('planProject').value);
  const list = $('plansList'), note = $('planNote'), panel = $('boqPanel');
  panel.hidden = true;
  if (!p) { list.innerHTML = '<div class="empty">اختر مشروعاً لعرض الخرائط المناسبة له.</div>'; note.textContent = ''; return; }
  const ratio = (p.geo && p.geo.ratio) || 60;
  note.textContent = p.landArea
    ? `مساحة أرضك ${num(p.landArea)} م² - أقصى مساحة للطابق حسب نسبة البناء (${ratio}%): ${num(Math.round(p.landArea * ratio / 100))} م²`
    : 'أدخل مساحة الأرض في المشروع ليقارنها النظام بمساحة الخرائط.';
  const plans = PLANS.filter(x => p.type === 'أخرى' || x.type === p.type);
  list.innerHTML = plans.map(pl => {
    const foot = pl.w * pl.d, big = p.landArea && foot > p.landArea * ratio / 100;
    const pick = me.role === 'client'
      ? (p.plan === pl.id ? '<strong class="res-good">✓ الخريطة المعتمدة</strong>' : `<button class="primary-btn small" data-choose-plan="${pl.id}">اعتماد الخريطة</button>`)
      : (p.plan === pl.id ? '<strong class="res-good">✓ معتمدة من العميل</strong>' : '');
    return `<div class="project-card ${p.plan === pl.id ? 'chosen' : ''}">${planSVG(pl)}<h3>${esc(pl.name)}</h3>
      <div class="meta">${pl.w}×${pl.d} م - ${pl.floors} طابق - مساحة البناء ${num(foot * pl.floors)} م²</div>
      ${big ? '<p class="res-bad">مساحة الطابق تتجاوز نسبة البناء المسموحة لأرضك.</p>' : ''}
      <button class="ghost-btn small" data-view3d="${pl.id}">عرض التصميم الواقعي</button> ${pick}</div>`;
  }).join('') || '<div class="empty">لا توجد خرائط لهذا النوع حالياً.</div>';
  const chosen = PLANS.find(x => x.id === p.plan);
  if (chosen) {
    const rows = boq(chosen, designOf(p));
    $('boqList').innerHTML = rows.map(b => `<tr><td>${b.name}</td><td>${num(b.qty)}</td><td>${b.unit}</td><td>${fmt(b.price)}</td><td>${fmt(b.qty * b.price)}</td></tr>`).join('');
    const total = rows.reduce((s, b) => s + b.qty * b.price, 0);
    $('boqTotal').innerHTML = `<strong>التكلفة التقديرية لهذه المواد: ${fmt(total)}</strong>` + (p.budget ? ` (${Math.round(total / p.budget * 100)}% من ميزانية المشروع)` : '');
    panel.hidden = false;
  }
}
$('planProject').addEventListener('change', renderPlans);
function choosePlan(id) {
  const p = getProject($('planProject').value);
  p.plan = id; save(); renderAll(); toast('تم اعتماد الخريطة');
  show3D(PLANS.find(x => x.id === id));
}
$('boqImport').addEventListener('click', () => {
  const p = getProject($('planProject').value), pl = p && PLANS.find(x => x.id === p.plan);
  if (!pl) return;
  p.materials = p.materials.filter(m => !m.fromPlan).concat(boq(pl, designOf(p)).map(b => ({
    id: uid(), name: b.name, unit: b.unit, qty: b.qty, price: b.price, supplierId: null, status: 'draft', fromPlan: true
  })));
  save(); renderAll(); toast('تمت إضافة الكميات إلى مواد المشروع');
});

/* BEGIN-WORLD */
const FACADE_COLORS = { 'أبيض': '#f3efe6', 'بيج': '#e3d3b4', 'رمادي': '#c3c6c7', 'ترابي': '#c9a27a' };
const STYLE_DEF = { modern: { kind: 'plaster', win: [2.0, 1.4] }, classic: { kind: 'plaster', win: [1.3, 1.7] }, brick: { kind: 'brick', win: [1.4, 1.3] } };

function makeTex(kind, base) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  if (kind === 'brick') {
    for (let y = 0; y < 128; y += 16) for (let x = (y / 16 % 2) * 16 - 16; x < 128; x += 32) {
      g.fillStyle = `hsl(${12 + Math.random() * 8},${45 + Math.random() * 10}%,${40 + Math.random() * 10}%)`;
      g.fillRect(x + 1, y + 1, 30, 14);
    }
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = kind === 'grass' ? `hsl(${90 + Math.random() * 30},${40 + Math.random() * 20}%,${25 + Math.random() * 15}%)` : `rgba(0,0,0,${Math.random() * 0.07})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// يبني المشهد الواقعي: البيت والواجهات والحديقة والسور حسب اختيارات العميل
function buildWorld(pl, dz, glass) {
  const { w, d, floors, fh } = pl, top = floors * fh, st = STYLE_DEF[dz.style] || STYLE_DEF.modern;
  const world = new THREE.Group(), house = new THREE.Group(), facade = new THREE.Group(), interior = new THREE.Group(), roofG = new THREE.Group();
  world.add(house, facade, interior, roofG); interior.visible = false;
  const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.9, metalness: 0 }, o));
  const box = (bw, bh, bd, x, y, z, m, g) => {
    const k = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m);
    k.castShadow = k.receiveShadow = true; k.position.set(x, y, z); (g || world).add(k); return k;
  };
  const plane = (pw, ph, x, z, m, y) => {
    const k = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), m);
    k.rotation.x = -Math.PI / 2; k.position.set(x, y, z); k.receiveShadow = true; world.add(k); return k;
  };
  const shellMats = [];
  const baseTex = makeTex(st.kind, st.kind === 'brick' ? '#d8cfc0' : (FACADE_COLORS[dz.color] || FACADE_COLORS['بيج']));
  const tile = st.kind === 'brick' ? 1.1 : 4;
  const wallMat = (len, h) => {
    const t = baseTex.clone(); t.needsUpdate = true; t.repeat.set(len / tile, h / tile);
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); shellMats.push(m); return m;
  };
  const trim = std(0xf3f0e8), dark = std(0x44484c), wood = std(0x5a3a22), cream = std(0xf3efe6), green = std(0x3f7d3a);
  const T = 0.3;

  // الجدران والطوابق
  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    box(w, fh, T, 0, y0 + fh / 2, d / 2 - T / 2, wallMat(w, fh), house);
    box(w, fh, T, 0, y0 + fh / 2, -d / 2 + T / 2, wallMat(w, fh), house);
    box(T, fh, d - 2 * T, w / 2 - T / 2, y0 + fh / 2, 0, wallMat(d, fh), house);
    box(T, fh, d - 2 * T, -w / 2 + T / 2, y0 + fh / 2, 0, wallMat(d, fh), house);
    if (f > 0) box(w + 0.12, 0.22, d + 0.12, 0, y0, 0, dz.style === 'modern' ? dark : trim, house);
    pl.rooms.forEach(([n, rx, ry, rw, rh]) => {
      const cx = rx + rw / 2 - w / 2, cz = ry + rh / 2 - d / 2;
      box(rw - 0.1, 0.06, rh - 0.1, cx, y0 + 0.03, cz, std(roomColor(n)), interior);
      box(rw, fh, 0.2, cx, y0 + fh / 2, cz - rh / 2, cream, interior); box(rw, fh, 0.2, cx, y0 + fh / 2, cz + rh / 2, cream, interior);
      box(0.2, fh, rh, cx - rw / 2, y0 + fh / 2, cz, cream, interior); box(0.2, fh, rh, cx + rw / 2, y0 + fh / 2, cz, cream, interior);
    });
  }
  // قاعدة حجرية
  box(w + 0.16, 0.5, 0.16, 0, 0.25, d / 2 + 0.08, std(0x8a8176), house); box(w + 0.16, 0.5, 0.16, 0, 0.25, -d / 2 - 0.08, std(0x8a8176), house);
  box(0.16, 0.5, d, w / 2 + 0.08, 0.25, 0, std(0x8a8176), house); box(0.16, 0.5, d, -w / 2 - 0.08, 0.25, 0, std(0x8a8176), house);

  // طابع الواجهة
  if (dz.style === 'classic') {
    box(w + 0.5, 0.4, d + 0.5, 0, top - 0.2, 0, trim, facade);
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => box(0.5, top, 0.5, sx * w / 2, top / 2, sz * d / 2, trim, facade));
  } else if (dz.style === 'modern') {
    box(w + 0.5, 0.35, d + 0.5, 0, top - 0.17, 0, dark, facade);
    box(w * 0.28, top, 0.2, -w * 0.3, top / 2, d / 2 + 0.1, std(0x5b5e62), facade);
  } else box(w + 0.3, 0.25, d + 0.3, 0, top - 0.12, 0, trim, facade);

  // الشبابيك
  const [ww, wh] = st.win;
  const addWindow = (lx, y, dist, th) => {
    const g = new THREE.Group();
    box(ww + 0.2, wh + 0.2, 0.14, 0, 0, 0.02, trim, g);
    box(ww, wh, 0.06, 0, 0, 0.1, glass, g);
    box(0.05, wh, 0.08, 0, 0, 0.13, dark, g);
    box(ww + 0.4, 0.1, 0.3, 0, -(wh / 2 + 0.15), 0.12, trim, g);
    if (st.kind === 'brick') box(ww + 0.5, 0.15, 0.2, 0, wh / 2 + 0.17, 0.1, trim, g);
    g.rotation.y = th;
    g.position.set(lx * Math.cos(th) + dist * Math.sin(th), y, -lx * Math.sin(th) + dist * Math.cos(th));
    facade.add(g);
  };
  for (let f = 0; f < floors; f++) {
    [0, Math.PI, Math.PI / 2, -Math.PI / 2].forEach(th => {
      const alongX = th === 0 || th === Math.PI, L = alongX ? w : d, dist = (alongX ? d : w) / 2;
      const n = Math.max(1, Math.floor(L / (ww + 1.6)));
      for (let i = 0; i < n; i++) {
        if (f === 0 && th === 0 && n % 2 === 1 && i === (n - 1) / 2) continue;
        addWindow(-L / 2 + (i + 0.5) * L / n, f * fh + fh * 0.55, dist, th);
      }
    });
  }
  // الباب والمدخل
  const door = new THREE.Group();
  box(1.7, 2.5, 0.16, 0, 1.25, 0.02, trim, door); box(1.3, 2.3, 0.1, 0, 1.2, 0.1, wood, door);
  box(0.08, 0.08, 0.1, 0.45, 1.1, 0.18, std(0xd4af37, { metalness: 0.8, roughness: 0.3 }), door);
  box(2.4, 0.2, 0.9, 0, 0.1, 0.45, std(0xa9a496), door); box(2.8, 0.18, 1.5, 0, 2.9, 0.7, dz.style === 'modern' ? dark : trim, door);
  if (dz.style === 'classic') { box(0.25, 2.8, 0.25, -1.2, 1.4, 1.3, trim, door); box(0.25, 2.8, 0.25, 1.2, 1.4, 1.3, trim, door); }
  door.position.set(0, 0, d / 2); facade.add(door);

  // الشرفات
  if (dz.balcony && floors > 1) {
    const bw = Math.min(w * 0.5, 5);
    for (let f = 1; f < floors; f++) {
      box(bw, 0.22, 1.4, 0, f * fh, d / 2 + 0.7, trim, facade);
      box(bw, 0.95, 0.05, 0, f * fh + 0.6, d / 2 + 1.38, glass, facade);
      box(0.05, 0.95, 1.4, -bw / 2, f * fh + 0.6, d / 2 + 0.7, glass, facade); box(0.05, 0.95, 1.4, bw / 2, f * fh + 0.6, d / 2 + 0.7, glass, facade);
    }
  }
  // الكراج والسيارة
  const gx = w / 2 + 2.2;
  if (dz.garage) {
    box(4.4, 3, 6, gx, 1.5, d / 2 - 3, wallMat(4.4, 3), house); box(4.7, 0.25, 6.3, gx, 3.12, d / 2 - 3, trim, house);
    box(3.4, 2.4, 0.08, gx, 1.25, d / 2 + 0.05, std(0x6b6f73), facade);
    for (let i = 0; i < 7; i++) box(3.4, 0.03, 0.1, gx, 0.2 + i * 0.33, d / 2 + 0.07, dark, facade);
    const car = new THREE.Group();
    box(1.8, 0.6, 4, 0, 0.6, 0, std(0xa6232b, { metalness: 0.5, roughness: 0.35 }), car); box(1.5, 0.5, 2, 0, 1.15, -0.2, glass, car);
    [[-0.9, -1.2], [0.9, -1.2], [-0.9, 1.2], [0.9, 1.2]].forEach(([x, z]) => {
      const wl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 16), std(0x111111)); wl.rotation.z = Math.PI / 2; wl.position.set(x, 0.35, z); car.add(wl);
    });
    car.position.set(gx, 0, d / 2 + 3.8); world.add(car);
  }
  // السطح
  box(w + 0.5, 0.3, d + 0.5, 0, top + 0.15, 0, std(0xb9b4a8), roofG);
  const pt = top + 0.7;
  box(w + 0.5, 0.8, 0.2, 0, pt, d / 2 + 0.15, wallMat(w, 0.8), roofG); box(w + 0.5, 0.8, 0.2, 0, pt, -d / 2 - 0.15, wallMat(w, 0.8), roofG);
  box(0.2, 0.8, d, w / 2 + 0.15, pt, 0, wallMat(d, 0.8), roofG); box(0.2, 0.8, d, -w / 2 - 0.15, pt, 0, wallMat(d, 0.8), roofG);
  [-1, 1].forEach(s => {
    const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.2, 20), std(0xf2f2f2)); tk.castShadow = true;
    tk.position.set(s * (w / 2 - 1.2), top + 0.9, -d / 2 + 1.2); roofG.add(tk);
  });
  if (dz.solar) for (let i = 0; i < 3; i++) {
    const sp = box(1.7, 0.05, 1, (i - 1) * 1.9, top + 0.85, -d / 2 + 3.2, std(0x1f3a5f, { metalness: 0.6, roughness: 0.3 }), roofG); sp.rotation.x = -0.45;
  }
  if (dz.terrace) {
    const px = w / 2 - 3, pz = d / 2 - 3;
    box(4, 0.06, 4, px, top + 0.33, pz, wood, roofG);
    [[-2, -2], [2, -2], [-2, 2], [2, 2]].forEach(([a, b]) => box(0.12, 2.3, 0.12, px + a, top + 1.45, pz + b, wood, roofG));
    for (let i = 0; i < 6; i++) box(4.3, 0.08, 0.15, px, top + 2.6, pz - 1.9 + i * 0.76, wood, roofG);
  }

  // الأرض والحديقة والسور
  const xMin = -w / 2 - 5, xMax = w / 2 + (dz.garage ? 6.5 : 5), zMax = d / 2 + 7, zMin = -d / 2 - (dz.pool ? 14 : 4);
  const pw = xMax - xMin, pdp = zMax - zMin, pcx = (xMin + xMax) / 2, pcz = (zMin + zMax) / 2;
  plane(500, 500, 0, 0, std(0xcdbf9d), -0.02);
  let gm = std(0xb9b2a3);
  if (dz.garden) { const gt = makeTex('grass', '#4f8a3c'); gt.repeat.set(pw / 3, pdp / 3); gm = std(0xffffff, { map: gt }); }
  plane(pw, pdp, pcx, pcz, gm, 0.01);
  plane(1.6, 7, 0, d / 2 + 3.5, std(0xd2cbbd), 0.03);
  if (dz.garage) plane(3.8, 7, gx, d / 2 + 3.5, std(0x6e6e70), 0.03);
  if (dz.garden) {
    const palm = (x, z) => {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 6, 10), std(0x7a5a3a)); tr.position.y = 3; tr.castShadow = true; g.add(tr);
      for (let i = 0; i < 10; i++) {
        const wr = new THREE.Group(); wr.position.y = 6; wr.rotation.y = i * Math.PI / 5;
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 3.2), green); fr.position.z = 1.6; fr.rotation.x = 0.35; fr.castShadow = true; wr.add(fr); g.add(wr);
      }
      world.add(g);
    };
    const tree = (x, z) => {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2, 8), std(0x6b4a2b)); tr.position.y = 1; tr.castShadow = true; g.add(tr);
      const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 12), green); c1.position.y = 3.2; c1.castShadow = true; g.add(c1);
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), green); c2.position.set(0.7, 4.2, 0.3); c2.castShadow = true; g.add(c2);
      world.add(g);
    };
    palm(xMin + 1.5, zMax - 2); palm(xMax - 1.2, zMax - 2); tree(xMin + 2, 0); tree(xMin + 2, zMin + 2); tree(xMax - 1.8, zMin + 2);
    for (let i = -2; i <= 2; i++) {
      const x = i * w / 6; if (Math.abs(x) < 1.4) continue;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), green); b.scale.set(1, 0.8, 1); b.position.set(x, 0.4, d / 2 + 0.9); b.castShadow = true; world.add(b);
    }
  }
  if (dz.pool) {
    const pz = -d / 2 - 7;
    plane(11, 7, 0, pz, std(0xd9d2c0), 0.02);
    plane(8, 4, 0, pz, new THREE.MeshPhongMaterial({ color: 0x2fa4c8, shininess: 100, specular: 0xffffff, transparent: true, opacity: 0.9 }), 0.08);
    box(8.4, 0.15, 0.2, 0, 0.08, pz - 2.1, trim); box(8.4, 0.15, 0.2, 0, 0.08, pz + 2.1, trim);
    box(0.2, 0.15, 4, -4.1, 0.08, pz, trim); box(0.2, 0.15, 4, 4.1, 0.08, pz, trim);
  }
  if (dz.fence) {
    const fm = std(0xe2dccd);
    box(pw, 2, 0.25, pcx, 1, zMin, fm); box(0.25, 2, pdp, xMin, 1, pcz, fm); box(0.25, 2, pdp, xMax, 1, pcz, fm);
    const gaps = [{ c: 0, w: 1.6 }].concat(dz.garage ? [{ c: gx, w: 4 }] : []).sort((a, b) => a.c - b.c);
    let cur = xMin;
    gaps.forEach(gp => {
      const l = gp.c - gp.w / 2;
      if (l > cur) box(l - cur, 2, 0.25, (cur + l) / 2, 1, zMax, fm);
      box(gp.w - 0.1, 1.6, 0.08, gp.c, 0.9, zMax, std(0x2f3b3a));
      cur = gp.c + gp.w / 2;
    });
    if (xMax > cur) box(xMax - cur, 2, 0.25, (cur + xMax) / 2, 1, zMax, fm);
  }
  return { world, facade, interior, roofG, shellMats, extent: Math.max(pw, pdp) };
}
/* END-WORLD */


const designOf = p => p.design || (p.design = { style: 'modern', color: 'بيج' });
const DESIGN_Q = [['garden', 'هل تريد حديقة خارجية بأشجار ونخيل؟'], ['garage', 'هل تريد كراج للسيارات؟'],
  ['fence', 'هل تريد سوراً خارجياً مع بوابة؟'], ['pool', 'هل تريد مسبحاً في الحديقة الخلفية؟'],
  ['balcony', 'هل تريد شرفات (بلكونات) في الطوابق العليا؟'], ['terrace', 'هل تريد تراساً مفتوحاً على السطح؟'],
  ['solar', 'هل تريد ألواح طاقة شمسية على السطح؟']];
const TIMES = {
  day: { top: '#6fb1e6', bot: '#dbeaf5', hemi: 0.75, sun: 0xffffff, si: 0.9, pos: [40, 60, 30], em: 0x000000 },
  sunset: { top: '#4b5d9b', bot: '#f6b27a', hemi: 0.45, sun: 0xffb36b, si: 0.8, pos: [-60, 22, 40], em: 0x000000 },
  night: { top: '#050914', bot: '#1b2845', hemi: 0.2, sun: 0x6f86c9, si: 0.25, pos: [-30, 50, 20], em: 0xb08a40 }
};
const skyTex = (a, b) => {
  const c = document.createElement('canvas'); c.width = 2; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 2, 256);
  return new THREE.CanvasTexture(c);
};

function show3D(pl) {
  if (typeof THREE === 'undefined') return alert('عرض التصميم يحتاج اتصالاً بالإنترنت لتحميل المكتبة.');
  const p = getProject($('planProject').value) || {};
  const dz = designOf(p), dis = me.role === 'client' && p.id ? '' : 'disabled';
  const opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `<div class="modal wide" role="dialog" aria-modal="true"><h3>${esc(pl.name)} - التصميم الواقعي</h3>
    <div class="v3d" id="v3d"></div>
    <div class="view-btns">
      <button class="ghost-btn small" data-view="front">واجهة أمامية</button><button class="ghost-btn small" data-view="corner">زاوية</button>
      <button class="ghost-btn small" data-view="side">واجهة جانبية</button><button class="ghost-btn small" data-view="top">من الأعلى</button>
      <select id="t3Time"><option value="day">نهاراً</option><option value="sunset">وقت الغروب</option><option value="night">ليلاً</option></select>
    </div>
    <div class="toggles"><label><input type="checkbox" id="t3Roof" checked> السقف</label>
      <label><input type="checkbox" id="t3Cut"> مقطع داخلي</label><label><input type="checkbox" id="t3Spin" checked> تدوير تلقائي</label></div>
    <h3 style="margin-top:16px">أسئلة لتخصيص التصميم</h3>
    <p class="hint">${dis ? 'العميل صاحب المشروع هو الذي يختار.' : 'اختياراتك تظهر مباشرة في التصميم، وتدخل في الكميات والتكلفة التقديرية.'}</p>
    <div class="q-grid">
      <label class="q"><span>ما نمط الواجهة الذي تفضله؟</span><select data-q="style" ${dis}>${opt('modern', 'عصري', dz.style)}${opt('classic', 'كلاسيكي', dz.style)}${opt('brick', 'طابوق عراقي', dz.style)}</select></label>
      <label class="q"><span>ما لون الواجهة؟</span><select data-q="color" ${dis}>${Object.keys(FACADE_COLORS).map(c => opt(c, c, dz.color)).join('')}</select></label>
      ${DESIGN_Q.map(([k, q]) => `<label class="q"><span>${q}</span><input type="checkbox" data-q="${k}" ${dz[k] ? 'checked' : ''} ${dis}></label>`).join('')}
    </div>
    <p class="hint">التصميم تقريبي لتوضيح الفكرة وليس مخططاً تنفيذياً. اسحب للتدوير، والعجلة أو القرص للتقريب.</p>
    <div class="modal-actions"><button class="ghost-btn" id="v3Close">إغلاق</button></div></div>`;
  document.body.appendChild(overlay);

  const el = $('v3d'), W = el.clientWidth, H = el.clientHeight;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(45, W / H, 0.1, 600);
  const rend = new THREE.WebGLRenderer({ antialias: true });
  rend.setSize(W, H); rend.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  rend.shadowMap.enabled = true; rend.shadowMap.type = THREE.PCFSoftShadowMap; el.appendChild(rend.domElement);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x887766, 0.75), sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 250 });
  scene.add(hemi, sun);
  const glass = new THREE.MeshPhongMaterial({ color: 0x7ea3bd, shininess: 140, specular: 0xffffff, transparent: true, opacity: 0.8 });

  let B;
  const refresh = () => {
    const cut = $('t3Cut').checked;
    B.interior.visible = cut; B.facade.visible = !cut; B.roofG.visible = $('t3Roof').checked && !cut;
    B.shellMats.forEach(m => { m.transparent = cut; m.opacity = cut ? 0.12 : 1; m.needsUpdate = true; });
  };
  const rebuild = () => {
    if (B) { scene.remove(B.world); B.world.traverse(o => o.geometry && o.geometry.dispose()); }
    B = buildWorld(pl, dz, glass); scene.add(B.world); refresh();
  };
  const applyTime = () => {
    const t = TIMES[$('t3Time').value];
    scene.background = skyTex(t.top, t.bot); scene.fog = new THREE.Fog(new THREE.Color(t.bot), 120, 320);
    hemi.intensity = t.hemi; sun.color.setHex(t.sun); sun.intensity = t.si; sun.position.set(...t.pos); glass.emissive.setHex(t.em);
  };
  rebuild(); applyTime();

  const top = pl.floors * pl.fh;
  let th = 0.6, ph = 1.2, r = Math.max(pl.w, pl.d) * 1.5 + 30, drag = null, raf;
  const tgt = new THREE.Vector3(0, top / 2, 0), cv = rend.domElement;
  cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    th -= (e.clientX - drag[0]) * 0.01; ph = Math.min(1.5, Math.max(0.2, ph - (e.clientY - drag[1]) * 0.01));
    drag = [e.clientX, e.clientY];
  });
  cv.addEventListener('pointerup', () => (drag = null));
  cv.addEventListener('wheel', e => { e.preventDefault(); r = Math.min(250, Math.max(10, r * (1 + e.deltaY * 0.001))); }, { passive: false });
  const loop = () => {
    if ($('t3Spin').checked && !drag) th += 0.004;
    cam.position.set(tgt.x + r * Math.sin(ph) * Math.sin(th), tgt.y + r * Math.cos(ph), tgt.z + r * Math.sin(ph) * Math.cos(th));
    cam.lookAt(tgt); rend.render(scene, cam);
    raf = requestAnimationFrame(loop);
  };
  loop();

  const VIEWS = { front: [0, 1.4], corner: [0.8, 1.15], side: [1.57, 1.4], top: [0.5, 0.3] };
  overlay.addEventListener('click', e => {
    const v = e.target.dataset && e.target.dataset.view;
    if (v) { [th, ph] = VIEWS[v]; $('t3Spin').checked = false; }
    if (e.target === overlay) close();
  });
  overlay.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.q) {
      dz[t.dataset.q] = t.type === 'checkbox' ? t.checked : t.value;
      save(); rebuild(); renderPlans();
    } else if (t.id === 't3Roof' || t.id === 't3Cut') refresh();
    else if (t.id === 't3Time') applyTime();
  });
  function close() { cancelAnimationFrame(raf); rend.dispose(); overlay.remove(); }
  $('v3Close').onclick = close;
}

/* ---------- تقارير الموقع اليومية ---------- */
function renderReports() {
  fillSelect($('reportProject'));
  const p = getProject($('reportProject').value);
  const list = p ? (p.reports || []).slice().reverse() : [];
  $('reportsList').innerHTML = list.length ? list.map(r => `<div class="project-card">
    <div class="row"><strong>${esc(r.date)}</strong><span>العمال: ${num(r.workers)}</span></div>
    <p>${esc(r.note)}</p>${me.role === 'engineer' ? `<button class="delete-btn" data-delete-report="${r.id}">حذف</button>` : ''}</div>`).join('')
    : '<div class="empty">لا توجد تقارير لهذا المشروع.</div>';
}
$('reportProject').addEventListener('change', renderReports);
$('reportDate').valueAsDate = new Date();
$('reportForm').addEventListener('submit', e => {
  e.preventDefault();
  const p = getProject($('reportProject').value);
  if (!p) return alert('اختر المشروع أولاً.');
  (p.reports = p.reports || []).push({ id: uid(), date: $('reportDate').value, workers: Number($('reportWorkers').value), note: $('reportNote').value.trim() });
  save(); e.target.reset(); $('reportDate').valueAsDate = new Date(); renderAll(); toast('تم حفظ التقرير');
});
function deleteReport(id) {
  const p = getProject($('reportProject').value);
  p.reports = p.reports.filter(r => r.id !== id);
  save(); renderAll();
}

/* ---------- مشاريع افتراضية داخل قوائم اختيار المشروع ---------- */
const defaultGroup = () => me && me.role === 'client'
  ? '<optgroup label="مشاريع افتراضية (اختر لإنشاء مشروع جاهز)">' + PROJECT_TYPES.map(t => `<option value="default:${t}">${t}</option>`).join('') + '</optgroup>' : '';
document.addEventListener('change', e => {
  const sel = e.target;
  if (sel.tagName !== 'SELECT' || !String(sel.value).startsWith('default:')) return;
  const type = sel.value.slice(8), b = prompt('ميزانية مشروع (' + type + ') بالدينار العراقي:', '');
  if (b === null) { sel.value = ''; return; }
  const c = me.client || {};
  const p = { id: uid(), ownerId: me.id, engineerId: null, name: 'مشروع ' + type, type, governorate: c.governorate || '', area: c.area || '',
    plot: '', landArea: 0, client: me.name, budget: Number(b) || 0, expenses: [], materials: [] };
  allProjects.push(p); save(); fillSelect(sel); sel.value = p.id;
  renderProjects(); renderDashboard(); toast('تم إنشاء مشروع ' + type);
}, true);

/* ---------- بدء التشغيل ---------- */
me = users.find(u => u.id === localStorage.getItem(SESSION)) || null;
enter();
