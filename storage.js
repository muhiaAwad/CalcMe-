const STORAGE_KEY = 'calcme_data';
const HISTORY_KEY = 'calcme_history';
const CUP_SIZE = 500;

function getTodayKey() {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function getDefaultData() {
  return {
    date: getTodayKey(),
    profile: {
      weight: 70,
      height: 170,
      age: 25,
      gender: 'male',
      activity: 1.2,
      goal: 'maintain'
    },
    exercises: [],
    water_ml: 0,
    sleep_hours: 0
  };
}

function mergeDefaults(data) {
  const defaults = getDefaultData();
  const merged = {
    date: data && data.date ? data.date : defaults.date,
    profile: { ...defaults.profile, ...(data && data.profile ? data.profile : {}) },
    exercises: Array.isArray(data && data.exercises) ? data.exercises : [],
    water_ml: typeof (data && data.water_ml) === 'number' ? data.water_ml : 0,
    sleep_hours: typeof (data && data.sleep_hours) === 'number' ? data.sleep_hours : 0
  };

  merged.profile.weight = merged.profile.weight ?? defaults.profile.weight;
  merged.profile.height = merged.profile.height ?? defaults.profile.height;
  merged.profile.age = merged.profile.age ?? defaults.profile.age;
  merged.profile.gender = merged.profile.gender ?? defaults.profile.gender;
  merged.profile.activity = merged.profile.activity ?? defaults.profile.activity;
  merged.profile.goal = merged.profile.goal ?? defaults.profile.goal;

  return merged;
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(mergeDefaults);
  } catch (e) {
    return [];
  }
}

function saveHistoryEntry(entry) {
  const history = loadHistory();
  const idx = history.findIndex(h => h.date === entry.date);
  const normalized = mergeDefaults(entry);
  if (idx >= 0) {
    history[idx] = normalized;
  } else {
    history.push(normalized);
  }
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch (e) {
    // silent fail
  }
}

let saveTimeout = null;

async function saveData(data) {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(async () => {
    const device_id = getDeviceId();
    const date = data.date || getTodayKey();
    try {
      await supabaseClient.from("daily_logs").upsert(
        { device_id, date, data, updated_at: new Date() },
        { onConflict: "device_id,date" }
      );
    } catch (e) {
      console.warn("Supabase save failed, using localStorage", e);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
    saveHistoryEntry(data);
  }, 500);
}

async function loadData() {
  const device_id = getDeviceId();
  const date = getTodayKey();
  try {
    const { data } = await supabaseClient
      .from("daily_logs")
      .select("data")
      .eq("device_id", device_id)
      .eq("date", date)
      .single();
    if (data?.data) return mergeDefaults(data.data);
  } catch (e) {
    console.warn("Supabase load failed, using localStorage", e);
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return mergeDefaults(JSON.parse(raw));
  } catch (e) {
    // silent fail
  }
  return getDefaultData();
}

async function loadDataByDate(date) {
  const device_id = getDeviceId();
  try {
    const { data } = await supabaseClient
      .from("daily_logs")
      .select("data")
      .eq("device_id", device_id)
      .eq("date", date)
      .single();
    return data?.data || null;
  } catch (e) {
    return null;
  }
}

async function loadAllData() {
  const device_id = getDeviceId();
  try {
    const { data } = await supabaseClient
      .from("daily_logs")
      .select("date, data")
      .eq("device_id", device_id)
      .order("date", { ascending: false });
    return data || [];
  } catch (e) {
    console.warn("Supabase loadAll failed", e);
    return [];
  }
}

async function flushSave(data) {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  const device_id = getDeviceId();
  const date = data.date || getTodayKey();
  try {
    await supabaseClient.from("daily_logs").upsert(
      { device_id, date, data, updated_at: new Date() },
      { onConflict: "device_id,date" }
    );
  } catch (e) {
    console.warn("Supabase flushSave failed, using localStorage", e);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
  saveHistoryEntry(data);
}

window.flushSave = flushSave;
window.loadAllData = loadAllData;
