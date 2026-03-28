// ============================================================
// TravelCost — app.js — SPA Router + UI Logic
// ============================================================

let currentScreen = '';
let currentTripId = null;
let mapInstance = null;

// --- INIT ---
document.addEventListener('DOMContentLoaded', async () => {
  initData();
  await initApp();
});

async function initApp() {
  await initSupabase();

  let session = null;
  if (isSupabaseConfigured()) {
    const { data } = await supabaseClient.auth.getSession();
    session = data.session;
  }

  const isLoggedIn = session || loadFromStorage('loggedIn');
  const route = getRouteFromHash();

  if (!isLoggedIn && route !== 'login') {
    window.location.hash = '#/login';
  } else {
    navigateTo(route || 'home');
  }
  
  setupRouter();
  setupEventListeners();
  setupOfflineDetection();
}

function initSupabase() {
  if (typeof supabase === 'undefined') return;
  supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  console.log('Supabase initialized');

  supabaseClient.auth.onAuthStateChange((event, session) => {
    console.log('Auth event:', event);
    if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
      saveToStorage('loggedIn', true);
      const user = session.user;
      updateUser({ 
        email: user.email, 
        name: user.user_metadata?.full_name || user.email.split('@')[0], 
        id: user.id,
        avatar: user.user_metadata?.avatar_url
      });
      
      if (window.location.hash.includes('login')) {
        window.location.hash = '#/home';
      }
    } else if (event === 'SIGNED_OUT') {
      removeFromStorage('loggedIn');
      window.location.hash = '#/login';
    }
  });
}

// --- ROUTER ---
function setupRouter() {
  window.addEventListener('hashchange', () => {
    const route = getRouteFromHash();
    navigateTo(route);
  });
}

function getRouteFromHash() {
  const hash = window.location.hash.replace('#/', '') || 'home';
  return hash;
}

async function navigateTo(route) {
  const isLoggedIn = loadFromStorage('loggedIn');
  if (!isLoggedIn && route !== 'login') { route = 'login'; window.location.hash = '#/login'; }

  // Parse route params
  let screenId = route;
  let param = null;
  if (route.startsWith('viagem/')) { screenId = 'viagem-detalhe'; param = route.split('/')[1]; currentTripId = param; }
  else if (route.startsWith('despesas/')) { screenId = 'despesas'; param = route.split('/')[1]; currentTripId = param; }

  // Hide all screens
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById('screen-' + screenId);
  if (target) { target.classList.add('active'); currentScreen = screenId; }
  else { document.getElementById('screen-home').classList.add('active'); currentScreen = 'home'; }

  // Update nav
  updateNav(screenId);
  updateTopBar(screenId);
  updateFab(screenId);

  // Render screen content
  await renderScreen(screenId, param);
  window.scrollTo(0, 0);
}

async function renderScreen(screenId, param) {
  switch(screenId) {
    case 'home': await renderHome(); break;
    case 'nova-viagem': renderNewTrip(); break;
    case 'viagem-detalhe': await renderTripDetail(param); break;
    case 'despesas': await renderExpenses(param); break;
    case 'viagens': await renderTrips(); break;
    case 'relatorios': await renderReports(); break;
    case 'perfil': renderProfile(); break;
  }
}

function updateNav(screenId) {
  document.querySelectorAll('.bottom-nav__item').forEach(item => {
    item.classList.toggle('active', item.dataset.nav === screenId || 
      (screenId === 'viagem-detalhe' && item.dataset.nav === 'viagens') ||
      (screenId === 'despesas' && item.dataset.nav === 'viagens'));
  });
  document.querySelectorAll('.top-bar__nav a').forEach(a => {
    a.classList.toggle('active', a.dataset.nav === screenId);
  });
}

function updateTopBar(screenId) {
  const topBar = document.getElementById('topBar');
  const bottomNav = document.getElementById('bottomNav');
  if (screenId === 'login') { topBar.style.display = 'none'; bottomNav.style.display = 'none'; }
  else { topBar.style.display = ''; bottomNav.style.display = ''; }
}

function updateFab(screenId) {
  const fab = document.getElementById('mainFab');
  const label = document.getElementById('fabLabel');
  if (screenId === 'home') { fab.classList.remove('hidden'); label.textContent = 'Nova Viagem'; fab.onclick = () => { window.location.hash = '#/nova-viagem'; }; }
  else if (screenId === 'despesas') { fab.classList.remove('hidden'); label.textContent = 'Adicionar Despesa'; fab.onclick = () => openExpenseModal(currentTripId); }
  else { fab.classList.add('hidden'); }
}

// --- EVENT LISTENERS ---
function setupEventListeners() {
  // Theme toggle
  document.getElementById('btnThemeToggle').addEventListener('click', toggleTheme);

  // Login form
  document.getElementById('loginForm').addEventListener('submit', handleLogin);
  
  document.getElementById('loginToggleBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    const btn = document.getElementById('loginBtnText');
    const toggle = document.getElementById('loginToggleText');
    const toggleBtn = document.getElementById('loginToggleBtn');
    if (btn.textContent === 'Entrar') { btn.textContent = 'Criar Conta'; toggle.textContent = 'Já tem conta?'; toggleBtn.textContent = 'Entrar'; }
    else { btn.textContent = 'Entrar'; toggle.textContent = 'Novo por aqui?'; toggleBtn.textContent = 'Criar Conta'; }
  });

  // Social login
  document.getElementById('btnGoogleLogin')?.addEventListener('click', handleGoogleLogin);

  // Welcome overlay
  document.getElementById('welcomeBtn').addEventListener('click', () => {
    document.getElementById('welcomeOverlay').classList.remove('active');
    window.location.hash = '#/home';
  });

  // New trip form
  document.getElementById('newTripForm').addEventListener('submit', (e) => { e.preventDefault(); submitNewTrip(); });

  // Trip preview on budget change
  ['tripBudget', 'tripStartDate', 'tripEndDate', 'tripPeople'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateTripPreview);
  });

  // Expense form
  document.getElementById('expenseForm').addEventListener('submit', handleExpenseSubmit);
  document.getElementById('expAmount').addEventListener('input', updateExpensePreview);

  // Search trips
  document.getElementById('searchTrips').addEventListener('input', (e) => renderTrips(e.target.value));

  // Filter buttons
  document.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-filter]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderTrips(document.getElementById('searchTrips').value, btn.dataset.filter);
    });
  });

  // Cities datalist
  const dl1 = document.getElementById('citiesListOrigin');
  const dl2 = document.getElementById('citiesListDest');
  BR_CITIES.forEach(c => {
    dl1.innerHTML += `<option value="${c}">`;
    dl2.innerHTML += `<option value="${c}">`;
  });
}

// --- AUTH ---
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;
  const isSignup = document.getElementById('loginBtnText').textContent === 'Criar Conta';
  const errorEl = document.getElementById('loginError');
  const errorText = document.getElementById('loginErrorText');

  errorEl.classList.add('hidden');

  if (isSupabaseConfigured()) {
    try {
      let result;
      if (isSignup) {
        result = await supabaseClient.auth.signUp({ email, password });
        if (result.error) throw result.error;
        showToast('Confirme seu e-mail para continuar!', 'success');
        return;
      } else {
        result = await supabaseClient.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
      }
      
      const user = result.data.user;
      updateUser({ email: user.email, name: user.email.split('@')[0], id: user.id });
    } catch (err) {
      errorText.textContent = err.message;
      errorEl.classList.remove('hidden');
      return;
    }
  } else {
    if (!email || password.length < 6) {
      errorText.textContent = 'Email e senha (min. 6 caracteres) obrigatórios.';
      errorEl.classList.remove('hidden');
      return;
    }
    updateUser({ email, name: email.split('@')[0] });
  }

  saveToStorage('loggedIn', true);
  finishAuth();
}

async function handleGoogleLogin() {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + window.location.pathname
      }
    });
    if (error) showToast('Erro Google: ' + error.message, 'error');
  } else {
    updateUser({ email: 'user@google.com', name: 'Viajante Google' });
    saveToStorage('loggedIn', true);
    finishAuth();
  }
}

function finishAuth() {
  const overlay = document.getElementById('welcomeOverlay');
  if (overlay) overlay.classList.add('active');
}

function handleLogout() {
  if (isSupabaseConfigured()) supabaseClient.auth.signOut();
  removeFromStorage('loggedIn');
  window.location.hash = '#/login';
  window.location.reload();
}

// --- THEME ---
function toggleTheme() {
  const html = document.documentElement;
  const newTheme = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', newTheme);
  updateUser({ theme: newTheme });
  destroyCharts();
  if (currentScreen === 'relatorios') renderReports();
}

// --- OFFLINE ---
function setupOfflineDetection() {
  window.addEventListener('offline', () => showToast('Você está offline. Dados locais disponíveis.', 'warning'));
  window.addEventListener('online', () => showToast('Conexão restaurada!', 'success'));
}

// --- TOAST ---
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const icons = { success: 'check_circle', error: 'error', warning: 'warning' };
  toast.innerHTML = `<span class="material-symbols-outlined icon-filled" style="font-size:1.25rem;">${icons[type]}</span><span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateX(100%)'; setTimeout(() => toast.remove(), 300); }, 3500);
}

// --- MODAL ---
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

function openExpenseModal(tripId, editId = null) {
  document.getElementById('expTripId').value = tripId;
  document.getElementById('expEditId').value = editId || '';
  document.getElementById('expDate').value = new Date().toISOString().split('T')[0];
  if (editId) {
    const exp = getExpenses().find(e => e.id === editId);
    if (exp) {
      document.getElementById('expCategory').value = exp.category;
      document.getElementById('expAmount').value = exp.amount;
      document.getElementById('expDate').value = exp.date;
      document.getElementById('expDescription').value = exp.description;
      document.getElementById('expSubmitText').textContent = 'Salvar';
    }
  } else {
    document.getElementById('expenseForm').reset();
    document.getElementById('expDate').value = new Date().toISOString().split('T')[0];
    document.getElementById('expSubmitText').textContent = 'Adicionar';
  }
  updateExpensePreview();
  openModal('modalExpense');
}

function updateExpensePreview() {
  const tripId = document.getElementById('expTripId').value;
  const amount = parseFloat(document.getElementById('expAmount').value) || 0;
  const editId = document.getElementById('expEditId').value;
  let current = 0; // Simplified for this push
  document.getElementById('expensePreviewTotal').textContent = formatCurrency(amount);
}

async function submitNewTrip() {
  try {
    const name = document.getElementById('tripName').value;
    const destination = document.getElementById('tripDestination').value;
    const startDate = document.getElementById('tripStartDate').value;
    const endDate = document.getElementById('tripEndDate').value;
    const budget = parseFloat(document.getElementById('tripBudget').value);
    const people = parseInt(document.getElementById('tripPeople').value);
    const description = document.getElementById('tripDescription').value;

    if (!name || !destination || !startDate || !endDate || isNaN(budget)) {
      showToast('Por favor, preencha todos os campos obrigatórios.', 'error');
      return;
    }

    const trip = { 
      title: name, 
      destination, 
      start_date: startDate, 
      end_date: endDate, 
      budget, 
      status: 'planning',
      description
    };
    
    await addTrip(trip);
    showToast('Viagem planejada com sucesso!', 'success');
    window.location.hash = '#/viagens';
  } catch (err) {
    console.error('Falha ao criar viagem:', err);
    showToast('Erro ao salvar no banco: ' + (err.message || 'Verifique sua conexão'), 'error');
  }
}

function handleExpenseSubmit(e) {
  e.preventDefault();
  const tripId = document.getElementById('expTripId').value;
  const editId = document.getElementById('expEditId').value;
  const data = {
    tripId,
    category: document.getElementById('expCategory').value,
    amount: parseFloat(document.getElementById('expAmount').value),
    date: document.getElementById('expDate').value,
    description: document.getElementById('expDescription').value,
    status: 'approved'
  };
  addExpense(data); showToast('Despesa adicionada!', 'success');
  closeModal('modalExpense');
  if (currentScreen === 'despesas') renderExpenses(tripId);
}

// --- RENDER FUNCTIONS ---
async function renderHome() {
  const trips = await getTrips();
  const activeTrip = trips[0];

  let activeTripHtml = '';
  if (activeTrip) {
    const spent = await getTripTotal(activeTrip.id);
    const pct = Math.round((spent / (activeTrip.budget || 1)) * 100);
    const st = getBudgetStatus(spent, activeTrip.budget);
    activeTripHtml = `
      <div class="card clickable-card mb-8" onclick="window.location.hash='#/viagem/${activeTrip.id}'">
        <h2 class="title-md mb-2">${activeTrip.name || activeTrip.title}</h2>
        <p class="body-sm text-muted mb-4">${activeTrip.destination}</p>
        <div class="progress-bar"><div class="progress-bar__fill progress-bar__fill--primary" style="width:${Math.min(pct,100)}%"></div></div>
      </div>`;
  }
  document.getElementById('homeBentoGrid').innerHTML = activeTripHtml;
}

async function renderTrips(search = '', filter = 'all') {
  let trips = await getTrips();
  const grid = document.getElementById('tripsGrid');
  if (!grid) return;
  
  const tripCards = await Promise.all(trips.map(async t => {
    const spent = await getTripTotal(t.id);
    const pct = Math.round((spent / (t.budget || 1)) * 100);
    return `<div class="card" onclick="window.location.hash='#/viagem/${t.id}'">
      <h4 class="title-md mb-1">${t.name || t.title}</h4>
      <p class="body-sm text-muted mb-4">${t.destination}</p>
      <div class="progress-bar"><div class="progress-bar__fill progress-bar__fill--primary" style="width:${Math.min(pct,100)}%"></div></div>
    </div>`;
  }));
  grid.innerHTML = tripCards.join('');
}

async function renderTripDetail(id) {
    const t = await getTripById(id);
    const el = document.getElementById('tripDetailContent');
    if (!t) return;
    el.innerHTML = `<div class="card"><h2>${t.title}</h2><p>${t.destination}</p></div>`;
}

function renderNewTrip() {}
async function renderExpenses(id) {}
async function renderReports() {}
function renderProfile() {}
function updateTripPreview() {}
