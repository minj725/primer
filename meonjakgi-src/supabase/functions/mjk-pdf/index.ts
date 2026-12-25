// 먼작기 기말 비공개 PDF(생화학) 내려받기.
// 브라우저가 CloverDrive 기기 키(localStorage primer_rec_device.key)와 파일 이름을 보내면,
// devices 표에서 그룹에 연결된 기기인지 확인하고 60초짜리 서명 주소를 돌려준다.
// {list:true}만 보내면 버킷에 올라와 있는 파일 이름 목록을 준다(키 필요 없음, 이름은 페이지에도 적혀 있음).
// 버킷 mjk-final은 비공개이고 읽기 정책이 없어 이 함수(service role)로만 꺼낼 수 있다.
import { createClient } from "npm:@supabase/supabase-js@2";

const BUCKET = "mjk-final";
const ORIGINS = ["https://minj725.github.io", "http://localhost:8000", "http://127.0.0.1:8000"];
const FILE_RE = /^[a-z0-9][a-z0-9-]{0,80}\.pdf$/;

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json(405, { error: "method" });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let key = "", file = "", dn = "";
  try {
    const b = await req.json();
    if (b.list) {
      const { data } = await sb.storage.from(BUCKET).list("", { limit: 100 });
      const files = (data ?? []).map((o) => o.name).filter((n) => FILE_RE.test(n));
      return json(200, { files });
    }
    key = String(b.key ?? "").trim();
    file = String(b.file ?? "").trim();
    dn = String(b.dn ?? "").trim().slice(0, 120);
  } catch {
    return json(400, { error: "body" });
  }
  if (!FILE_RE.test(file)) return json(400, { error: "file" });
  if (!key || key.length > 100) return json(403, { error: "no-device" });

  const { data: dev } = await sb.from("devices").select("group_id").eq("device_key", key).maybeSingle();
  const group = dev?.group_id ?? null;
  await sb.from("mjk_pdf_log").insert({ device_key: key, group_id: group, file, ok: !!group });
  if (!group) return json(403, { error: "no-device" });

  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(file, 60, dn ? { download: dn } : undefined);
  if (error || !data?.signedUrl) return json(404, { error: "missing" });
  return json(200, { url: data.signedUrl });
});
