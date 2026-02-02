// 1) Mets tes infos ici
const SUPABASE_URL = "COLLE_TON_PROJECT_URL";
const SUPABASE_ANON_KEY = "COLLE_TON_ANON_KEY";

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --- Helpers temps
function toISO(dateStr, timeStr) {
  // construit une date locale, puis convertit en ISO (UTC)
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  const dt = new Date(y, m - 1, d, hh, mm, 0);
  return dt.toISOString();
}
function minutes(timeStr) {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
}

// --- UI refs
const authCard = document.getElementById("authCard");
const appDiv = document.getElementById("app");

const emailEl = document.getElementById("email");
const passEl = document.getElementById("password");
const authMsg = document.getElementById("authMsg");

const dateEl = document.getElementById("date");
const startEl = document.getElementById("start");
const endEl = document.getElementById("end");
const personEl = document.getElementById("person");
const kindEl = document.getElementById("kind");
const notesEl = document.getElementById("notes");
const msg = document.getElementById("msg");
const list = document.getElementById("list");

document.getElementById("btnLogin").addEventListener("click", login);
document.getElementById("btnSignup").addEventListener("click", signup);
document.getElementById("btnLogout").addEventListener("click", logout);
document.getElementById("btnAdd").addEventListener("click", addShift);

function show(el, yes) { el.classList.toggle("hidden", !yes); }
function setMsg(el, text, ok=false) {
  el.textContent = text;
  el.className = ok ? "msg ok" : "msg";
}

// --- Auth
async function signup() {
  setMsg(authMsg, "");
  const email = emailEl.value.trim();
  const password = passEl.value;
  const { error } = await sb.auth.signUp({ email, password });
  if (error) return setMsg(authMsg, error.message);
  setMsg(authMsg, "Compte créé ✅ (connecte-toi)", true);
}

async function login() {
  setMsg(authMsg, "");
  const email = emailEl.value.trim();
  const password = passEl.value;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return setMsg(authMsg, error.message);
  setMsg(authMsg, "Connecté ✅", true);
  await refreshUI();
}

async function logout() {
  await sb.auth.signOut();
  await refreshUI();
}

// --- Data
async function fetchShifts() {
  const { data, error } = await sb
    .from("shifts")
    .select("*")
    .order("start_ts", { ascending: true });
  if (error) {
    console.error(error);
    return [];
  }
  return data;
}

function sameDay(iso, dateStr) {
  const d = new Date(iso);
  // date locale au format YYYY-MM-DD
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}` === dateStr;
}

async function addShift() {
  setMsg(msg, "");
  const date = dateEl.value;
  const start = startEl.value;
  const end = endEl.value;
  const person = personEl.value.trim();
  const kind = kindEl.value;
  const notes = notesEl.value.trim();

  if (!date || !start || !end || !person) return setMsg(msg, "Remplis tous les champs obligatoires.");
  if (minutes(end) <= minutes(start)) return setMsg(msg, "L’heure de fin doit être après le début.");

  // anti-chevauchement côté client (simple)
  const shifts = await fetchShifts();
  const overlap = shifts.some(s => {
    if (!sameDay(s.start_ts, date)) return false;

    const sStart = new Date(s.start_ts);
    const sEnd = new Date(s.end_ts);

    // minutes local
    const a = sStart.getHours() * 60 + sStart.getMinutes();
    const b = sEnd.getHours() * 60 + sEnd.getMinutes();
    const ns = minutes(start);
    const ne = minutes(end);

    return !(ns >= b || ne <= a);
  });
  if (overlap) return setMsg(msg, "Créneau déjà pris (chevauchement).");

  const payload = {
    start_ts: toISO(date, start),
    end_ts: toISO(date, end),
    person,
    kind,
    notes: notes || null
  };

  const { error } = await sb.from("shifts").insert([payload]);
  if (error) return setMsg(msg, error.message);

  setMsg(msg, "Ajouté ✅", true);
  dateEl.value = startEl.value = endEl.value = personEl.value = "";
  notesEl.value = "";
  await render();
}

async function deleteShift(id) {
  const { error } = await sb.from("shifts").delete().eq("id", id);
  if (error) {
    console.error(error);
    setMsg(msg, error.message);
    return;
  }
  await render();
}

async function render() {
  const shifts = await fetchShifts();
  list.innerHTML = "";

  if (shifts.length === 0) {
    list.innerHTML = `<li class="muted">Aucun créneau.</li>`;
    return;
  }

  for (const s of shifts) {
    const li = document.createElement("li");
    li.className = "item";

    const start = new Date(s.start_ts);
    const end = new Date(s.end_ts);

    li.innerHTML = `
      <div>
        <strong>${escapeHtml(s.person)}</strong> — ${escapeHtml(s.kind)}<br>
        <span class="muted">
          ${start.toLocaleString("fr-FR")} → ${end.toLocaleString("fr-FR")}
        </span><br>
        ${s.notes ? `<span>📝 ${escapeHtml(s.notes)}</span>` : ""}
      </div>
      <button class="danger">Supprimer</button>
    `;

    li.querySelector("button").addEventListener("click", () => deleteShift(s.id));
    list.appendChild(li);
  }
}

function escapeHtml(str) {
  return (str ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"
  }[c]));
}

// --- Boot
async function refreshUI() {
  const { data } = await sb.auth.getSession();
  const loggedIn = !!data.session;

  show(authCard, !loggedIn);
  show(appDiv, loggedIn);

  if (loggedIn) await render();
}
refreshUI();
