/* ============================================================
   LibraryOS — Frontend Application Logic
   ============================================================ */

const API = '/api';
let authToken = localStorage.getItem('lms_token') || null;
let currentUser = JSON.parse(localStorage.getItem('lms_user') || 'null');
let selectedSearchItem = null;
let currentMembershipId = null;
let allItemsCache = [];
let currentReturnTransaction = null;

// ============================================================
// UTILITY
// ============================================================
const $ = id => document.getElementById(id);
const val = id => $(id)?.value?.trim() || '';

async function apiCall(path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json', ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) }
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

function showToast(msg, type = 'success') {
  const t = $('toast');
  t.textContent = msg;
  t.className = `toast toast-${type} show`;
  setTimeout(() => { t.className = 'toast'; }, 3500);
}

function showError(id, msg) { const el = $(id); if (el) { el.textContent = msg; el.classList.remove('hidden'); } }
function hideError(id) { const el = $(id); if (el) el.classList.add('hidden'); }

function badge(val, map) {
  const cls = map[val] || 'badge-inactive';
  return `<span class="badge ${cls}">${val || '—'}</span>`;
}

const statusBadge = v => badge(v, { available: 'badge-available', issued: 'badge-issued', overdue: 'badge-overdue', returned: 'badge-returned', lost: 'badge-lost', damaged: 'badge-damaged' });
const memberBadge = v => badge(v, { active: 'badge-active', inactive: 'badge-inactive', cancelled: 'badge-cancelled' });
const typeBadge = v => badge(v, { book: 'badge-book', movie: 'badge-movie' });
const reqBadge = v => badge(v, { pending: 'badge-pending', fulfilled: 'badge-fulfilled', cancelled: 'badge-cancelled' });

function fmtDate(d) { return d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
function fmtCur(n) { return n !== null && n !== undefined ? '₹' + parseFloat(n).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '—'; }

function togglePw(id, btn) {
  const el = $(id);
  if (!el) return;
  el.type = el.type === 'password' ? 'text' : 'password';
  btn.textContent = el.type === 'password' ? '👁' : '🙈';
}

// ============================================================
// AUTH
// ============================================================
async function handleLogin(e) {
  e.preventDefault();
  hideError('loginError');
  const btn = $('loginBtn');
  btn.innerHTML = '<span class="spinner"></span>Signing in…';
  btn.disabled = true;
  try {
    const data = await apiCall('/auth/login', 'POST', { username: val('loginUsername'), password: val('loginPassword') });
    authToken = data.token;
    currentUser = data.user;
    localStorage.setItem('lms_token', authToken);
    localStorage.setItem('lms_user', JSON.stringify(currentUser));
    initApp();
  } catch (err) {
    showError('loginError', err.message);
  } finally {
    btn.innerHTML = 'Sign In';
    btn.disabled = false;
  }
}

function handleLogout() {
  authToken = null; currentUser = null;
  localStorage.removeItem('lms_token'); localStorage.removeItem('lms_user');
  $('loginScreen').classList.add('active');
  $('mainApp').classList.remove('active');
  $('loginUsername').value = ''; $('loginPassword').value = '';
}

// ============================================================
// APP INIT
// ============================================================
function initApp() {
  if (!authToken || !currentUser) { $('loginScreen').classList.add('active'); return; }
  $('loginScreen').classList.remove('active');
  $('mainApp').classList.add('active');

  // Set user info in UI
  const initials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  $('sidebarAvatar').textContent = initials;
  $('topbarAvatar').textContent = initials;
  $('sidebarName').textContent = currentUser.name;
  $('topbarName').textContent = currentUser.name;
  $('sidebarRole').textContent = currentUser.is_admin ? 'Administrator' : 'User';

  // Hide admin-only items for non-admins
  document.querySelectorAll('.admin-only').forEach(el => {
    el.style.display = currentUser.is_admin ? '' : 'none';
  });

  navigate('dashboard');
  setTodayDates();
  loadDropdowns();
}

function setTodayDates() {
  const today = new Date().toISOString().split('T')[0];
  ['issueDate', 'addMemStartDate'].forEach(id => { const el = $(id); if (el) { el.value = today; el.min = today; } });
  const ret = new Date(); ret.setDate(ret.getDate() + 15);
  const retEl = $('issueReturnDate');
  if (retEl) { retEl.value = ret.toISOString().split('T')[0]; retEl.min = today; retEl.max = ret.toISOString().split('T')[0]; }
  calcMembershipEnd();
}

// ============================================================
// NAVIGATION
// ============================================================
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const pg = $(`page-${page}`);
  if (pg) pg.classList.add('active');
  const nav = document.querySelector(`.nav-item[data-page="${page}"]`);
  if (nav) nav.classList.add('active');
  const titles = {
    dashboard: 'Dashboard', checkAvailability: 'Book Availability', issueBook: 'Issue Book',
    returnBook: 'Return Book', payFine: 'Pay Fine', masterBooks: 'Master List of Books',
    masterMovies: 'Master List of Movies', masterMemberships: 'Memberships',
    activeIssues: 'Active Issues', overdueReturns: 'Overdue Returns', issueRequests: 'Issue Requests',
    addMembership: 'Add Membership', updateMembership: 'Update Membership',
    addBook: 'Add Book / Movie', updateBook: 'Update Book / Movie', userManagement: 'User Management'
  };
  $('topbarTitle').textContent = titles[page] || page;
  if (window.innerWidth < 900) $('sidebar').classList.remove('open');
  loadPageData(page);
}

function loadPageData(page) {
  switch (page) {
    case 'dashboard': loadDashboard(); break;
    case 'checkAvailability': loadSearchDropdowns(); liveSearch(); break;
    case 'issueBook': loadIssueForm(); break;
    case 'returnBook': loadReturnForm(); break;
    case 'payFine': loadPayFineForm(); break;
    case 'masterBooks': loadMasterBooks(); break;
    case 'masterMovies': loadMasterMovies(); break;
    case 'masterMemberships': loadMemberships(); break;
    case 'activeIssues': loadActiveIssues(); break;
    case 'overdueReturns': loadOverdueReturns(); break;
    case 'issueRequests': loadIssueRequests(); break;
    case 'addBook': break;
    case 'updateBook': loadUpdateBook(); break;
    case 'userManagement': loadUserManagement(); break;
  }
}

function toggleSidebar() {
  $('sidebar').classList.toggle('open');
}

// ============================================================
// LOAD DROPDOWNS
// ============================================================
async function loadDropdowns() {
  try {
    const data = await apiCall('/items');
    allItemsCache = data.data || [];
    // Authors for search filter
    const authors = [...new Set(allItemsCache.map(i => i.author_name).filter(Boolean))].sort();
    const authSel = $('searchAuthor');
    if (authSel) { authSel.innerHTML = '<option value="">All Authors</option>' + authors.map(a => `<option value="${a}">${a}</option>`).join(''); }

    // Issued items for return
    const issuedItems = allItemsCache.filter(i => i.status === 'issued');
    const retSel = $('returnItemSelect');
    if (retSel) retSel.innerHTML = '<option value="">— Select Item —</option>' + issuedItems.map(i => `<option value="${i.id}" data-serial="${i.serial_number}" data-author="${i.author_name||''}">${i.name} (${i.serial_number})</option>`).join('');

    // Available items for issue
    const availItems = allItemsCache.filter(i => i.status === 'available');
    const issSel = $('issueItemSelect');
    if (issSel) issSel.innerHTML = '<option value="">— Select Item —</option>' + availItems.map(i => `<option value="${i.id}" data-author="${i.author_name||''}">${i.name} (${i.serial_number})</option>`).join('');

    // All items for update
    const updSel = $('updBookSelect');
    if (updSel) updSel.innerHTML = '<option value="">— Select Item —</option>' + allItemsCache.map(i => `<option value="${i.id}">${i.name} (${i.serial_number})</option>`).join('');
  } catch (err) { console.error('Dropdown load error:', err); }

  try {
    const mdata = await apiCall('/memberships?status=active');
    const members = mdata.data || [];
    const memSel = $('issueMembership');
    if (memSel) memSel.innerHTML = '<option value="">— Select Member —</option>' + members.map(m => `<option value="${m.id}">${m.first_name} ${m.last_name} (${m.membership_number})</option>`).join('');
  } catch {}
}

async function loadSearchDropdowns() { await loadDropdowns(); }

// ============================================================
// DASHBOARD
// ============================================================
async function loadDashboard() {
  try {
    const data = await apiCall('/users/dashboard');
    const d = data.data;
    $('stat-books').textContent = d.totalBooks;
    $('stat-movies').textContent = d.totalMovies;
    $('stat-available').textContent = d.availableItems;
    $('stat-issued').textContent = d.activeIssues;
    $('stat-overdue').textContent = d.overdueItems;
    $('stat-members').textContent = d.activeMembers;
    $('stat-fines').textContent = parseFloat(d.pendingFines).toFixed(2);
    $('stat-requests').textContent = d.pendingRequests;
  } catch (err) { showToast('Could not load dashboard stats', 'error'); }

  try {
    const ov = await apiCall('/transactions/overdue');
    const tbody = $('dashOverdueTable').querySelector('tbody');
    const rows = ov.data || [];
    if (!rows.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="5">No overdue items 🎉</td></tr>'; return; }
    tbody.innerHTML = rows.slice(0, 10).map(r => `
      <tr>
        <td>${r.first_name} ${r.last_name}</td>
        <td>${r.item_name}</td>
        <td>${fmtDate(r.due_date)}</td>
        <td><span class="badge badge-overdue">${r.days_overdue} days</span></td>
        <td>${fmtCur(r.fine_amount)}</td>
      </tr>`).join('');
  } catch {}
}

// ============================================================
// BOOK AVAILABILITY / SEARCH
// ============================================================
async function liveSearch() {
  const name = val('searchName');
  const author = val('searchAuthor');
  const type = val('searchType');
  const cat = val('searchCategory');
  selectedSearchItem = null;
  $('searchSelectionBar').classList.add('hidden');
  try {
    const qs = new URLSearchParams({ ...(name&&{search:name}), ...(author&&{author}), ...(type&&{type}), ...(cat&&{category:cat}) }).toString();
    const data = await apiCall(`/items${qs ? '?' + qs : ''}`);
    renderSearchResults(data.data || []);
  } catch (err) { showToast('Search failed: ' + err.message, 'error'); }
}

function renderSearchResults(items) {
  const tbody = $('searchResultsTable').querySelector('tbody');
  if (!items.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="7">No items found.</td></tr>'; return; }
  tbody.innerHTML = items.map(i => `
    <tr>
      <td>${i.status === 'available' ? `<input type="radio" name="searchRadio" value="${i.id}" onclick="selectSearchItem(${i.id},'${i.name.replace(/'/g,"\\'")}','${(i.author_name||'').replace(/'/g,"\\'")}','${i.serial_number}')"/>` : ''}</td>
      <td>${i.serial_number}</td>
      <td><strong>${i.name}</strong></td>
      <td>${i.author_name || '—'}</td>
      <td>${i.category}</td>
      <td>${typeBadge(i.type)}</td>
      <td>${statusBadge(i.status)}</td>
    </tr>`).join('');
}

function selectSearchItem(id, name, author, serial) {
  selectedSearchItem = { id, name, author, serial };
  $('selectedItemInfo').textContent = `Selected: ${name} (${serial})`;
  $('searchSelectionBar').classList.remove('hidden');
}

function goIssueFromSearch() {
  if (!selectedSearchItem) return;
  navigate('issueBook');
  setTimeout(() => {
    const sel = $('issueItemSelect');
    if (sel) { sel.value = selectedSearchItem.id; onIssueItemSelect(); }
  }, 300);
}

function goRequestFromSearch() {
  if (!selectedSearchItem) { showToast('No item selected', 'error'); return; }
  showModal('Place Issue Request', `
    <div class="form-group"><label>Select Membership</label>
    <select id="reqMemberSel"><option value="">— Select —</option></select></div>`,
    [{ label: 'Confirm Request', action: submitRequest }]
  );
  apiCall('/memberships?status=active').then(d => {
    const sel = $('reqMemberSel');
    if (sel) sel.innerHTML = '<option value="">— Select —</option>' + (d.data||[]).map(m => `<option value="${m.id}">${m.first_name} ${m.last_name} (${m.membership_number})</option>`).join('');
  });
}

async function submitRequest() {
  const mid = val('reqMemberSel');
  if (!mid) { showToast('Please select a membership', 'error'); return; }
  try {
    await apiCall('/transactions/request', 'POST', { membership_id: mid, item_id: selectedSearchItem.id });
    showToast('Issue request placed successfully!');
    closeModal();
  } catch (err) { showToast(err.message, 'error'); }
}

// ============================================================
// ISSUE BOOK
// ============================================================
async function loadIssueForm() { await loadDropdowns(); setTodayDates(); }

function onIssueItemSelect() {
  const sel = $('issueItemSelect');
  const opt = sel.options[sel.selectedIndex];
  $('issueAuthor').value = opt ? (opt.dataset.author || '') : '';
}

function autoFillReturnDate() {
  const issue = $('issueDate').value;
  if (!issue) return;
  const ret = new Date(issue); ret.setDate(ret.getDate() + 15);
  const retEl = $('issueReturnDate');
  retEl.value = ret.toISOString().split('T')[0];
  retEl.max = ret.toISOString().split('T')[0];
  retEl.min = issue;
}

async function submitIssue() {
  hideError('issueError');
  const item_id = val('issueItemSelect');
  const membership_id = val('issueMembership');
  const issue_date = val('issueDate');
  const return_date = val('issueReturnDate');
  const remarks = val('issueRemarks');
  if (!item_id) { showError('issueError', 'Please select a book or movie.'); return; }
  if (!membership_id) { showError('issueError', 'Please select a membership.'); return; }
  if (!issue_date) { showError('issueError', 'Issue date is required.'); return; }
  try {
    await apiCall('/transactions/issue', 'POST', { item_id, membership_id, issue_date, return_date, remarks });
    showToast('Book issued successfully!');
    resetIssueForm();
    loadDropdowns();
    showModal('Transaction Completed', '<div style="text-align:center;padding:12px"><div style="font-size:48px">✅</div><p style="margin-top:12px;font-size:16px;color:#065f46;font-weight:600">Issue recorded successfully</p></div>', []);
  } catch (err) { showError('issueError', err.message); }
}

function resetIssueForm() { $('issueItemSelect').value = ''; $('issueAuthor').value = ''; $('issueMembership').value = ''; $('issueRemarks').value = ''; setTodayDates(); }

// ============================================================
// RETURN BOOK
// ============================================================
async function loadReturnForm() { await loadDropdowns(); $('returnDate').value = new Date().toISOString().split('T')[0]; }

async function onReturnItemSelect() {
  const sel = $('returnItemSelect');
  const opt = sel.options[sel.selectedIndex];
  if (!opt || !opt.value) { $('returnSerial').value = ''; $('returnAuthor').value = ''; $('returnIssueDate').value = ''; currentReturnTransaction = null; return; }
  $('returnSerial').value = opt.dataset.serial || '';
  $('returnAuthor').value = opt.dataset.author || '';
  // Fetch active transaction
  try {
    const data = await apiCall(`/transactions?status=issued`);
    const tx = (data.data||[]).find(t => String(t.item_id) === String(opt.value));
    if (tx) { currentReturnTransaction = tx; $('returnIssueDate').value = fmtDate(tx.issue_date); $('returnDate').value = tx.due_date ? tx.due_date.split('T')[0] : ''; }
  } catch {}
}

async function submitReturn() {
  hideError('returnError');
  const item_id = val('returnItemSelect');
  if (!item_id) { showError('returnError', 'Please select a book/movie to return.'); return; }
  const serial = val('returnSerial');
  if (!serial) { showError('returnError', 'Serial number is required.'); return; }
  const actual_return_date = val('returnDate');
  const remarks = val('returnRemarks');
  try {
    const result = await apiCall('/transactions/return', 'POST', { serial_number: serial, actual_return_date, remarks });
    const tx = result.data;
    if (tx.fine_calculated > 0 && !tx.fine_paid) {
      showToast(`Return recorded. Fine of ₹${tx.fine_calculated} is pending. Please pay fine.`, 'error');
      navigate('payFine');
    } else {
      showToast('Book returned successfully!');
      showModal('Return Completed', `<div style="text-align:center;padding:12px"><div style="font-size:48px">📥</div><p style="margin-top:12px;font-size:16px;font-weight:600">Return processed successfully</p></div>`, []);
    }
    resetReturnForm();
    loadDropdowns();
  } catch (err) { showError('returnError', err.message); }
}

function resetReturnForm() { $('returnItemSelect').value = ''; $('returnAuthor').value = ''; $('returnSerial').value = ''; $('returnIssueDate').value = ''; $('returnRemarks').value = ''; $('returnDate').value = new Date().toISOString().split('T')[0]; }

// ============================================================
// PAY FINE
// ============================================================
async function loadPayFineForm() {
  try {
    const data = await apiCall('/transactions?status=overdue');
    const sel = $('fineTransactionSelect');
    const rows = data.data || [];
    sel.innerHTML = '<option value="">— Select Overdue Item —</option>' + rows.map(r => `<option value="${r.id}">${r.item_name} — ${r.first_name} ${r.last_name} (Fine: ₹${r.fine_calculated})</option>`).join('');
    if (!rows.length) sel.innerHTML = '<option value="">No overdue transactions</option>';
  } catch {}
}

async function onFineTransactionSelect() {
  const id = val('fineTransactionSelect');
  $('fineDetails').style.display = id ? 'block' : 'none';
  if (!id) return;
  try {
    const data = await apiCall(`/transactions?status=overdue`);
    const tx = (data.data||[]).find(t => String(t.id) === String(id));
    if (!tx) return;
    $('fineBookName').value = tx.item_name;
    $('fineAuthor').value = tx.first_name + ' ' + tx.last_name;
    $('fineSerial').value = tx.serial_number;
    $('fineIssueDate').value = fmtDate(tx.issue_date);
    $('fineDueDate').value = fmtDate(tx.due_date);
    $('fineActualReturn').value = new Date().toISOString().split('T')[0];
    $('fineAmount').value = '₹' + parseFloat(tx.fine_calculated).toFixed(2);
    $('finePaidCheck').checked = false;
  } catch {}
}

async function submitPayFine() {
  hideError('fineError');
  const tid = val('fineTransactionSelect');
  if (!tid) { showError('fineError', 'Please select a transaction.'); return; }
  if (!$('finePaidCheck').checked) { showError('fineError', 'Please check "Fine Paid" to confirm payment before completing return.'); return; }
  try {
    await apiCall('/transactions/pay-fine', 'POST', { transaction_id: tid, fine_paid: true });
    showToast('Fine paid and return completed!');
    loadPayFineForm();
    $('fineDetails').style.display = 'none';
    showModal('Fine Paid', `<div style="text-align:center;padding:12px"><div style="font-size:48px">💳</div><p style="margin-top:12px;font-size:16px;font-weight:600;color:#065f46">Transaction completed successfully</p></div>`, []);
  } catch (err) { showError('fineError', err.message); }
}

// ============================================================
// REPORTS
// ============================================================
async function loadMasterBooks() {
  try {
    const data = await apiCall('/items?type=book');
    const tbody = $('booksTable').querySelector('tbody');
    const rows = data.data || [];
    if (!rows.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="8">No books found.</td></tr>'; return; }
    tbody.innerHTML = rows.map(r => `<tr><td>${r.serial_number}</td><td><strong>${r.name}</strong></td><td>${r.author_name||'—'}</td><td>${r.category}</td><td>${statusBadge(r.status)}</td><td>${fmtCur(r.cost)}</td><td>${fmtDate(r.procurement_date)}</td><td>${r.quantity}</td></tr>`).join('');
  } catch (err) { showToast('Error loading books: ' + err.message, 'error'); }
}

async function loadMasterMovies() {
  try {
    const data = await apiCall('/items?type=movie');
    const tbody = $('moviesTable').querySelector('tbody');
    const rows = data.data || [];
    if (!rows.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="8">No movies found.</td></tr>'; return; }
    tbody.innerHTML = rows.map(r => `<tr><td>${r.serial_number}</td><td><strong>${r.name}</strong></td><td>${r.author_name||'—'}</td><td>${r.category}</td><td>${statusBadge(r.status)}</td><td>${fmtCur(r.cost)}</td><td>${fmtDate(r.procurement_date)}</td><td>${r.quantity}</td></tr>`).join('');
  } catch (err) { showToast('Error loading movies: ' + err.message, 'error'); }
}

async function loadMemberships() {
  try {
    const data = await apiCall('/memberships');
    const tbody = $('membershipsTable').querySelector('tbody');
    const rows = data.data || [];
    if (!rows.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="9">No memberships found.</td></tr>'; return; }
    tbody.innerHTML = rows.map(r => `<tr><td><strong>${r.membership_number}</strong></td><td>${r.first_name} ${r.last_name}</td><td>${r.contact_number||'—'}</td><td>${r.contact_address||'—'}</td><td>${r.aadhar_card_no||'—'}</td><td>${fmtDate(r.start_date)}</td><td>${fmtDate(r.end_date)}</td><td>${memberBadge(r.status)}</td><td>${fmtCur(r.amount_pending)}</td></tr>`).join('');
  } catch (err) { showToast('Error loading memberships', 'error'); }
}

async function loadActiveIssues() {
  try {
    const data = await apiCall('/transactions/active-issues');
    const tbody = $('activeIssuesTable').querySelector('tbody');
    const rows = data.data || [];
    if (!rows.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="7">No active issues.</td></tr>'; return; }
    tbody.innerHTML = rows.map(r => `<tr><td>${r.serial_number}</td><td><strong>${r.item_name}</strong></td><td>${r.first_name} ${r.last_name}</td><td>${r.membership_number}</td><td>${fmtDate(r.issue_date)}</td><td>${fmtDate(r.due_date)}</td><td>${statusBadge(r.status)}</td></tr>`).join('');
  } catch (err) { showToast('Error loading active issues', 'error'); }
}

async function loadOverdueReturns() {
  try {
    const data = await apiCall('/transactions/overdue');
    const tbody = $('overdueTable').querySelector('tbody');
    const rows = data.data || [];
    if (!rows.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="7">No overdue returns 🎉</td></tr>'; return; }
    tbody.innerHTML = rows.map(r => `<tr><td>${r.serial_number}</td><td><strong>${r.item_name}</strong></td><td>${r.first_name} ${r.last_name} (${r.membership_number})</td><td>${fmtDate(r.issue_date)}</td><td>${fmtDate(r.due_date)}</td><td><span class="badge badge-overdue">${r.days_overdue} days</span></td><td><strong style="color:var(--error)">${fmtCur(r.fine_amount)}</strong></td></tr>`).join('');
  } catch (err) { showToast('Error loading overdue returns', 'error'); }
}

async function loadIssueRequests() {
  try {
    const data = await apiCall('/transactions/requests');
    const tbody = $('requestsTable').querySelector('tbody');
    const rows = data.data || [];
    if (!rows.length) { tbody.innerHTML = '<tr class="empty-row"><td colspan="6">No pending requests.</td></tr>'; return; }
    tbody.innerHTML = rows.map(r => `<tr><td>${r.membership_number}</td><td>${r.first_name} ${r.last_name}</td><td>${r.item_name}</td><td>${fmtDate(r.requested_date)}</td><td>${reqBadge(r.status)}</td><td>${fmtDate(r.fulfilled_date)}</td></tr>`).join('');
  } catch (err) { showToast('Error loading requests', 'error'); }
}

// ============================================================
// FILTER TABLE (client-side)
// ============================================================
function filterTable(tableId, q) {
  const tbl = $(tableId);
  if (!tbl) return;
  const term = q.toLowerCase();
  tbl.querySelectorAll('tbody tr').forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(term) ? '' : 'none';
  });
}

// ============================================================
// ADD MEMBERSHIP
// ============================================================
function calcMembershipEnd() {
  const start = val('addMemStartDate');
  const dur = document.querySelector('input[name="addMemDuration"]:checked')?.value || '6_months';
  if (!start) { $('addMemEndDate').value = ''; return; }
  const d = new Date(start);
  if (dur === '6_months') d.setMonth(d.getMonth() + 6);
  else if (dur === '1_year') d.setFullYear(d.getFullYear() + 1);
  else if (dur === '2_years') d.setFullYear(d.getFullYear() + 2);
  $('addMemEndDate').value = fmtDate(d.toISOString().split('T')[0]);
}

async function submitAddMembership() {
  hideError('addMemError');
  const first_name = val('addMemFirstName');
  const last_name = val('addMemLastName');
  if (!first_name || !last_name) { showError('addMemError', 'First and last name are required.'); return; }
  const payload = {
    first_name, last_name,
    contact_number: val('addMemContact'),
    contact_address: val('addMemAddress'),
    aadhar_card_no: val('addMemAadhar'),
    start_date: val('addMemStartDate'),
    membership_duration: document.querySelector('input[name="addMemDuration"]:checked')?.value || '6_months'
  };
  try {
    const data = await apiCall('/memberships', 'POST', payload);
    showToast(`Membership ${data.data.membership_number} created!`);
    resetAddMembership();
    showModal('Membership Added', `<div style="text-align:center;padding:12px"><div style="font-size:48px">🪪</div><p style="font-size:16px;font-weight:600;color:#065f46;margin-top:12px">Membership created</p><p style="margin-top:8px;color:#374151">ID: <strong>${data.data.membership_number}</strong></p></div>`, []);
  } catch (err) { showError('addMemError', err.message); }
}

function resetAddMembership() { ['addMemFirstName','addMemLastName','addMemContact','addMemAddress','addMemAadhar'].forEach(id => $(id).value = ''); setTodayDates(); calcMembershipEnd(); }

// ============================================================
// UPDATE MEMBERSHIP
// ============================================================
let lookupTimer;
function lookupMembership() {
  clearTimeout(lookupTimer);
  lookupTimer = setTimeout(async () => {
    const num = val('updMemNumber');
    $('updMemDetails').style.display = 'none';
    if (num.length < 5) return;
    try {
      const data = await apiCall('/memberships');
      const m = (data.data||[]).find(x => x.membership_number.toLowerCase() === num.toLowerCase());
      if (!m) return;
      currentMembershipId = m.id;
      $('updMemName').value = `${m.first_name} ${m.last_name}`;
      $('updMemEndDate').value = fmtDate(m.end_date);
      $('updMemStatus').value = m.status;
      $('updMemDetails').style.display = 'block';
    } catch {}
  }, 500);
}

function toggleUpdAction() {
  const action = document.querySelector('input[name="updMemAction"]:checked')?.value;
  $('updExtendOptions').style.display = action === 'extend' ? 'block' : 'none';
}

async function submitUpdateMembership() {
  hideError('updMemError');
  if (!currentMembershipId) { showError('updMemError', 'Please enter a valid membership number.'); return; }
  const action = document.querySelector('input[name="updMemAction"]:checked')?.value;
  const payload = action === 'cancel'
    ? { membership_remove: true }
    : { membership_extension: document.querySelector('input[name="updExtDuration"]:checked')?.value || '6_months' };
  try {
    await apiCall(`/memberships/${currentMembershipId}`, 'PUT', payload);
    showToast('Membership updated successfully!');
    $('updMemNumber').value = '';
    $('updMemDetails').style.display = 'none';
    currentMembershipId = null;
  } catch (err) { showError('updMemError', err.message); }
}

// ============================================================
// ADD BOOK/MOVIE
// ============================================================
function updateSerialHint() {} // visual hint could be added

async function submitAddBook() {
  hideError('addBookError');
  const name = val('addItemName');
  const serial_number = val('addItemSerial');
  const category = val('addItemCategory');
  const author_name = val('addItemAuthor');
  if (!name) { showError('addBookError', 'Name is required.'); return; }
  if (!serial_number) { showError('addBookError', 'Serial number is required.'); return; }
  if (!category) { showError('addBookError', 'Please select a category.'); return; }
  if (!author_name) { showError('addBookError', 'Author/Director is required.'); return; }
  const payload = {
    serial_number, type: document.querySelector('input[name="addItemType"]:checked')?.value || 'book',
    name, author_name, category,
    cost: val('addItemCost') || 0,
    procurement_date: val('addItemDate') || null,
    quantity: val('addItemQty') || 1
  };
  try {
    await apiCall('/items', 'POST', payload);
    showToast('Item added to catalogue!');
    resetAddBookForm();
    loadDropdowns();
  } catch (err) { showError('addBookError', err.message); }
}

function resetAddBookForm() { ['addItemName','addItemAuthor','addItemSerial','addItemCost','addItemDate'].forEach(id => $(id).value = ''); $('addItemQty').value = '1'; $('addItemCategory').value = ''; }

// ============================================================
// UPDATE BOOK
// ============================================================
async function loadUpdateBook() {
  try {
    const data = await apiCall('/items');
    const sel = $('updBookSelect');
    sel.innerHTML = '<option value="">— Select Item —</option>' + (data.data||[]).map(i => `<option value="${i.id}">${i.name} (${i.serial_number})</option>`).join('');
  } catch {}
}

async function loadItemForUpdate() {
  const id = val('updBookSelect');
  $('updBookFields').style.display = id ? 'block' : 'none';
  if (!id) return;
  try {
    const data = await apiCall(`/items/${id}`);
    const i = data.data;
    $('updItemName').value = i.name;
    $('updItemAuthor').value = i.author_name || '';
    $('updItemCategory').value = i.category;
    $('updItemStatus').value = i.status;
    $('updItemCost').value = i.cost;
    $('updItemQty').value = i.quantity;
    $('updItemDate').value = i.procurement_date ? i.procurement_date.split('T')[0] : '';
    document.querySelectorAll('input[name="updItemType"]').forEach(r => r.checked = r.value === i.type);
  } catch (err) { showToast('Error loading item: ' + err.message, 'error'); }
}

async function submitUpdateBook() {
  hideError('updBookError');
  const id = val('updBookSelect');
  if (!id) { showError('updBookError', 'Please select an item.'); return; }
  const payload = {
    type: document.querySelector('input[name="updItemType"]:checked')?.value || 'book',
    name: val('updItemName'),
    author_name: val('updItemAuthor'),
    category: val('updItemCategory'),
    status: val('updItemStatus'),
    cost: val('updItemCost'),
    quantity: val('updItemQty'),
    procurement_date: val('updItemDate') || null
  };
  if (!payload.name) { showError('updBookError', 'Name is required.'); return; }
  try {
    await apiCall(`/items/${id}`, 'PUT', payload);
    showToast('Item updated successfully!');
    loadDropdowns();
  } catch (err) { showError('updBookError', err.message); }
}

// ============================================================
// USER MANAGEMENT
// ============================================================
async function loadUserManagement() {
  try {
    const data = await apiCall('/users');
    const tbody = $('usersTable').querySelector('tbody');
    const users = data.data || [];
    tbody.innerHTML = users.map(u => `<tr><td><strong>${u.name}</strong></td><td>${u.username}</td><td>${u.is_admin ? '<span class="badge badge-overdue">Admin</span>' : '<span class="badge badge-issued">User</span>'}</td><td>${u.is_active ? '<span class="badge badge-active">Active</span>' : '<span class="badge badge-inactive">Inactive</span>'}</td></tr>`).join('');
    // Populate existing user select
    const sel = $('existingUserSelect');
    sel.innerHTML = '<option value="">— Select User —</option>' + users.map(u => `<option value="${u.id}" data-name="${u.name}" data-admin="${u.is_admin}" data-active="${u.is_active}">${u.name} (${u.username})</option>`).join('');
  } catch (err) { showToast('Error loading users', 'error'); }
}

function toggleUserAction() {
  const v = document.querySelector('input[name="userAction"]:checked')?.value;
  $('newUserForm').style.display = v === 'new' ? 'block' : 'none';
  $('existingUserForm').style.display = v === 'existing' ? 'block' : 'none';
}

function loadUserForEdit() {
  const sel = $('existingUserSelect');
  const opt = sel.options[sel.selectedIndex];
  $('existingUserFields').style.display = opt.value ? 'block' : 'none';
  if (!opt.value) return;
  $('editUserName').value = opt.dataset.name || '';
  $('editUserActive').checked = opt.dataset.active === '1';
  $('editUserAdmin').checked = opt.dataset.admin === '1';
  $('editUserPassword').value = '';
}

async function submitNewUser() {
  hideError('newUserError');
  const name = val('newUserName'), username = val('newUserUsername'), password = val('newUserPassword');
  if (!name || !username || !password) { showError('newUserError', 'Name, username and password are required.'); return; }
  try {
    await apiCall('/users', 'POST', { name, username, password, is_admin: $('newUserAdmin').checked, is_active: $('newUserActive').checked });
    showToast('User created successfully!');
    $('newUserName').value = ''; $('newUserUsername').value = ''; $('newUserPassword').value = '';
    loadUserManagement();
  } catch (err) { showError('newUserError', err.message); }
}

async function submitUpdateUser() {
  hideError('editUserError');
  const id = val('existingUserSelect');
  if (!id) { showError('editUserError', 'Please select a user.'); return; }
  const payload = {
    name: val('editUserName'),
    is_admin: $('editUserAdmin').checked,
    is_active: $('editUserActive').checked,
    ...(val('editUserPassword') ? { password: val('editUserPassword') } : {})
  };
  try {
    await apiCall(`/users/${id}`, 'PUT', payload);
    showToast('User updated!');
    loadUserManagement();
  } catch (err) { showError('editUserError', err.message); }
}

// ============================================================
// MODAL
// ============================================================
function showModal(title, body, actions = []) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = body;
  $('modalFooter').innerHTML = actions.length
    ? actions.map(a => `<button class="btn-primary" onclick="(${a.action})()">${a.label}</button>`).join('') + '<button class="btn-ghost" onclick="closeModal()">Close</button>'
    : '<button class="btn-primary" onclick="closeModal()">OK</button>';
  $('modalOverlay').classList.remove('hidden');
}

function closeModal() { $('modalOverlay').classList.add('hidden'); }

// ============================================================
// INIT ON LOAD
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  if (authToken && currentUser) initApp();
  else { $('loginScreen').classList.add('active'); }
});
