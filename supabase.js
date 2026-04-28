const SUPABASE_URL = "https://ghjeedvqnacgpmxubgsu.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdoamVlZHZxbmFjZ3BteHViZ3N1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyNDU0NTAsImV4cCI6MjA5MjgyMTQ1MH0.3mE5LGAdFMFM20wUh3XrEIxt_5dXuNMbnJuSllYGTHg";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function getDeviceId() {
  let id = localStorage.getItem("calcme_device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("calcme_device_id", id);
  }
  return id;
}
