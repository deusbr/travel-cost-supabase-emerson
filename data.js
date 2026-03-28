// TravelCost — data.js
const SUPABASE_URL = 'https://gqnzvaseiyimpaiobxib.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdxbnp2YXNlaXlpbXBhaW9ieGliIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MjEyNzgsImV4cCI6MjA5MDI5NzI3OH0.ebxPvkrmCzCh2TMacUnVNB2YFyOHwxfF7rVc-pYM5to';

let supabaseClient = null;

function initSupabase() {
  if (typeof supabase !== 'undefined') {
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
}

function isSupabaseConfigured() { return !!supabaseClient; }

function saveToStorage(key, data) { localStorage.setItem(`tc_${key}`, JSON.stringify(data)); }
function loadFromStorage(key) { return JSON.parse(localStorage.getItem(`tc_${key}`)); }
function removeFromStorage(key) { localStorage.removeItem(`tc_${key}`); }

function formatCurrency(v) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v); }
function formatDateShort(d) { return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }); }

const STATUS = {
  planning: { label: 'Planejando' },
  active: { label: 'Em Andamento' },
  completed: { label: 'Concluída' },
  over: { label: 'Acima do Orçamento' }
};

const BR_CITIES = ['São Paulo, SP', 'Rio de Janeiro, RJ', 'Salvador, BA', 'Curitiba, PR'];

function initData() {
  if (!loadFromStorage('trips')) saveToStorage('trips', []);
}

async function getTrips() {
  if (isSupabaseConfigured()) {
    const { data } = await supabaseClient.from('trips').select('*').order('created_at', { ascending: false });
    return data || [];
  }
  return loadFromStorage('trips') || [];
}

async function getTripById(id) {
  if (isSupabaseConfigured()) {
    const { data } = await supabaseClient.from('trips').select('*').eq('id', id).single();
    return data;
  }
  return (await getTrips()).find(t => t.id === id);
}

async function getTripTotal(id) {
    if (isSupabaseConfigured()) {
        const { data } = await supabaseClient.from('expenses').select('amount').eq('trip_id', id);
        return (data || []).reduce((s,e) => s + e.amount, 0);
    }
    return 0;
}

async function addTrip(trip) {
  if (isSupabaseConfigured()) {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (user) trip.user_id = user.id;
    await supabaseClient.from('trips').insert([trip]);
  }
  const trips = await getTrips();
  if (!trip.id) trip.id = crypto.randomUUID();
  trips.push(trip);
  saveToStorage('trips', trips);
  return trip;
}

async function addExpense(expense) {
  if (isSupabaseConfigured()) await supabaseClient.from('expenses').insert([expense]);
}

function getBudgetStatus(spent, budget) {
  const pct = (spent / budget) * 100;
  return pct > 100 ? 'danger' : (pct >= 80 ? 'warning' : 'ok');
}

function updateUser(u) { saveToStorage('user', { ...loadFromStorage('user'), ...u }); }
function getUser() { return loadFromStorage('user') || {}; }
function destroyCharts() {}
