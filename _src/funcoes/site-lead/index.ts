// Edge Function `site-lead` (Supabase ysjfexcqbwsxwksyevwt)
// Recebe os formulários do site consultoriacoral.com.br, grava em
// public.site_leads e avisa o time da Coral por e-mail (Resend).
//
// Publicar:  supabase functions deploy site-lead --project-ref ysjfexcqbwsxwksyevwt --no-verify-jwt
// (o formulário é público: a função faz a própria checagem de origem,
//  campos, robô e excesso de envios).
//
// Segredos usados (supabase secrets set ...):
//   RESEND_API_KEY   chave do Resend. Sem ela o pedido é gravado e marcado
//                    aviso_email = 'sem_chave' (nada se perde).
//   LEAD_EMAIL_TO    quem recebe o aviso; vários separados por vírgula.
//   LEAD_EMAIL_FROM  remetente. Padrão: onboarding@resend.dev, que só
//                    entrega para o e-mail dono da conta Resend até o
//                    domínio consultoriacoral.com.br ser verificado lá.
//   TRACKING_SHARED_TOKEN  já existe; serve de pimenta do hash do IP.

import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const EMAIL_PARA = (Deno.env.get("LEAD_EMAIL_TO") ?? "")
  .split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);  // o Resend compara maiúsculas
const EMAIL_DE = Deno.env.get("LEAD_EMAIL_FROM") ?? "Site da Coral <onboarding@resend.dev>";
const PIMENTA = Deno.env.get("TRACKING_SHARED_TOKEN") ?? "coral-site";

const ORIGENS = [
  "https://www.consultoriacoral.com.br",
  "https://consultoriacoral.com.br",
  "http://localhost:8161",
  "http://127.0.0.1:8161",
];

const LIMITE_POR_IP = 5;        // pedidos por IP em 10 minutos
const LIMITE_GERAL = 60;        // pedidos no total em 10 minutos (protege a cota de e-mail)
const TAMANHO_MAXIMO = 8_000;   // bytes do corpo

const FORMULARIOS: Record<string, string> = {
  consultoria: "Diagnóstico da Consultoria",
  tech: "Carol (Coral Tech)",
  contato: "Contato",
};
const QUARTOS: Record<string, string> = {
  "ate-10": "Até 10",
  "11-20": "De 11 a 20",
  "21-40": "De 21 a 40",
  "mais-40": "Mais de 40",
  "abrindo": "Ainda está abrindo",
};
const DORES: Record<string, string> = {
  "vazia-fora-feriado": "Vazia fora dos feriados",
  "cheia-conta-nao-fecha": "Cheia, mas a conta não fecha",
  "comissao": "Comissão alta no Booking e na Decolar",
  "whatsapp-noite": "WhatsApp sem resposta à noite",
  "organizar-precos": "Precisa organizar preços e canais",
};
const PAGINAS: Record<string, string> = {
  "/": "Consultoria (página inicial)",
  "/coral-tech/": "Coral Tech",
  "/contato/": "Contato",
};
const CHAVES_ORIGEM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid"];
const CODIGOS_DE_CLIQUE = ["gclid", "fbclid"];   // cortados, não servem: ou vão inteiros ou não vão

function cabecalhos(origem: string | null): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
  if (origem && ORIGENS.includes(origem)) {
    h["Access-Control-Allow-Origin"] = origem;
    h["Access-Control-Allow-Headers"] = "content-type";
    h["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

function resposta(corpo: unknown, status: number, origem: string | null) {
  return new Response(JSON.stringify(corpo), { status, headers: cabecalhos(origem) });
}

// Texto de uma linha: tira caracteres de controle, junta espaços, limita.
function texto(v: unknown, max: number): string | null | false {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return false;
  const s = v.replace(/[\u0000-\u001F\u007F]+/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  return s.length > max ? false : s;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function telefoneLegivel(d: string): string {
  const local = d.startsWith("55") ? d.slice(2) : d;
  if (local.length < 10) return d;
  const ddd = local.slice(0, 2), resto = local.slice(2);
  return `(${ddd}) ${resto.slice(0, resto.length - 4)}-${resto.slice(-4)}`;
}

async function sha256(s: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

type Lead = {
  formulario: string; nome: string; hospedagem: string; whatsapp: string; cidade: string;
  quartos: string; email: string | null; dor: string | null; pagina: string | null;
  origem: Record<string, string>; visitor_key: string | null;
};

function valida(b: Record<string, unknown>): { lead?: Lead; erro?: string } {
  const formulario = typeof b.formulario === "string" && b.formulario in FORMULARIOS ? b.formulario : null;
  if (!formulario) return { erro: "formulario" };
  const nome = texto(b.nome, 120), hospedagem = texto(b.hospedagem, 160), cidade = texto(b.cidade, 120);
  if (!nome) return { erro: "nome" };
  if (!hospedagem) return { erro: "hospedagem" };
  if (!cidade) return { erro: "cidade" };

  // Brasil: DDD (dois dígitos de 1 a 9) + celular com 9 na frente (9 dígitos) ou fixo (8 dígitos).
  const whatsLocal = typeof b.whatsapp === "string" ? b.whatsapp.replace(/\D/g, "") : "";
  if (!/^[1-9][1-9](9[0-9]{8}|[2-8][0-9]{7})$/.test(whatsLocal)) return { erro: "whatsapp" };
  const whats = "55" + whatsLocal;

  const quartos = typeof b.quartos === "string" && b.quartos in QUARTOS ? b.quartos : null;
  if (!quartos) return { erro: "quartos" };

  const emailBruto = texto(b.email, 200);
  if (emailBruto === false) return { erro: "email" };
  const email = emailBruto ? emailBruto.toLowerCase() : null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { erro: "email" };

  const dor = typeof b.dor === "string" && b.dor ? (b.dor in DORES ? b.dor : false) : null;
  if (dor === false) return { erro: "dor" };

  if (b.consentimento !== "sim") return { erro: "consentimento" };

  const paginaBruta = texto(b.pagina, 200);
  const pagina = paginaBruta && paginaBruta.startsWith("/") ? paginaBruta : null;

  const origem: Record<string, string> = {};
  if (b.origem && typeof b.origem === "object" && !Array.isArray(b.origem)) {
    for (const k of CHAVES_ORIGEM) {
      const v = texto((b.origem as Record<string, unknown>)[k], CODIGOS_DE_CLIQUE.includes(k) ? 500 : 80);
      if (v) origem[k] = v;
    }
  }

  const vk = typeof b.visitor_key === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(b.visitor_key)
    ? b.visitor_key : null;

  return {
    lead: {
      formulario, nome, hospedagem, whatsapp: whats, cidade, quartos,
      email, dor, pagina, origem, visitor_key: vk,
    },
  };
}

function montaEmail(l: Lead, id: string, quando: Date) {
  const primeiroNome = l.nome.split(" ")[0];
  const msg = `Olá, ${primeiroNome}! Aqui é da Coral Consultoria Hoteleira. ` +
    `Recebi seu pedido pelo site sobre a ${l.hospedagem} e quero entender melhor o momento de vocês.`;
  const linkWhats = `https://wa.me/${l.whatsapp}?text=${encodeURIComponent(msg)}`;
  const data = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Recife", dateStyle: "short", timeStyle: "short",
  }).format(quando);
  const origem = l.origem.utm_source
    ? [l.origem.utm_source, l.origem.utm_medium, l.origem.utm_campaign].filter(Boolean).join(" / ")
    : (l.origem.gclid ? "Google Ads" : l.origem.fbclid ? "Meta (Facebook/Instagram)" : "Direto / sem origem marcada");

  const linhas: [string, string][] = [
    ["Pedido", FORMULARIOS[l.formulario]],
    ["Nome", l.nome],
    ["Hospedagem", l.hospedagem],
    ["Cidade", l.cidade],
    ["Quartos", QUARTOS[l.quartos]],
    ["WhatsApp", telefoneLegivel(l.whatsapp)],
    ["E-mail", l.email ?? "não informou"],
    ["O que mais pesa", l.dor ? DORES[l.dor] : "não marcou"],
    ["Veio de", origem],
    ["Página", l.pagina ? (PAGINAS[l.pagina] ?? l.pagina) : "-"],
    ["Recebido em", data + " (Recife)"],
  ];

  const tabela = linhas.map(([k, v]) =>
    `<tr><td style="padding:6px 12px 6px 0;color:#5b6b7c;white-space:nowrap;vertical-align:top">${esc(k)}</td>` +
    `<td style="padding:6px 0;color:#0C2747;font-weight:600">${esc(v)}</td></tr>`).join("");

  const html = `<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;background:#f3f6f8;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#fff;border-radius:12px;padding:24px;border:1px solid #dfe7ee">
<p style="margin:0 0 4px;color:#0A5191;font-size:13px;letter-spacing:.04em;text-transform:uppercase">Novo pedido pelo site</p>
<h1 style="margin:0 0 16px;font-size:22px;color:#0C2747">${esc(l.hospedagem)}</h1>
<table style="border-collapse:collapse;font-size:15px;line-height:1.4">${tabela}</table>
<p style="margin:24px 0 8px"><a href="${esc(linkWhats)}" style="display:inline-block;background:#0A5191;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700">Chamar ${esc(primeiroNome)} no WhatsApp</a></p>
<p style="margin:16px 0 0;color:#5b6b7c;font-size:12px">A pessoa autorizou contato por WhatsApp e e-mail sobre este pedido. Registro ${esc(id)} na tabela site_leads.</p>
</div></div></body></html>`;

  const txt = linhas.map(([k, v]) => `${k}: ${v}`).join("\n") +
    `\n\nChamar no WhatsApp: ${linkWhats}\n\nRegistro ${id} na tabela site_leads.`;

  return {
    assunto: `Novo pedido no site: ${l.hospedagem} (${l.cidade})`.slice(0, 180),
    html, txt,
  };
}

async function avisaPorEmail(l: Lead, id: string, quando: Date): Promise<"enviado" | "falhou" | "sem_chave"> {
  if (!RESEND_API_KEY || EMAIL_PARA.length === 0) return "sem_chave";
  const e = montaEmail(l, id, quando);
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: EMAIL_DE,
        to: EMAIL_PARA,
        subject: e.assunto,
        html: e.html,
        text: e.txt,
        ...(l.email ? { reply_to: l.email } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      console.error("resend_recusou", r.status, (await r.text()).slice(0, 300));
      return "falhou";
    }
    return "enviado";
  } catch (err) {
    console.error("resend_erro", String(err));
    return "falhou";
  }
}

// Leitura dos pedidos pelo serviço Comercial (?comercial=pendentes|entregues). Só entra quem traz o segredo
// próprio dele, do qual o banco guarda apenas o sha256. Para os demais, a resposta é a de um endereço que não existe.
async function comercial(req: Request, acao: string): Promise<Response> {
  const nada = () => new Response("Not Found", { status: 404 });
  const json = (corpo: unknown) => new Response(JSON.stringify(corpo), { headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST" || (acao !== "pendentes" && acao !== "entregues")) return nada();
  const segredo = req.headers.get("x-coral-segredo") ?? "";
  if (segredo.length < 32 || segredo.length > 200) return nada();
  const { data: guardado } = await supabase.from("comercial_segredo").select("hash").eq("id", 1).maybeSingle();
  if (!guardado || guardado.hash !== await sha256(segredo)) return nada();

  if (acao === "pendentes") {
    const { data, error } = await supabase.from("site_leads")
      .select("id,criado_em,formulario,nome,hospedagem,whatsapp,cidade,quartos,email,dor,pagina,origem")
      .is("entregue_comercial_em", null).order("criado_em").limit(50);
    if (error) return new Response("", { status: 503 });
    return json({ pedidos: data });
  }
  let ids: unknown;
  try {
    ids = (await req.json()).ids;
  } catch {
    return nada();
  }
  if (!Array.isArray(ids) || ids.length > 50 || !ids.every((i) => typeof i === "string" && /^[0-9a-f-]{36}$/.test(i))) {
    return nada();
  }
  const { error } = await supabase.from("site_leads")
    .update({ entregue_comercial_em: new Date().toISOString() }).in("id", ids).is("entregue_comercial_em", null);
  if (error) return new Response("", { status: 503 });
  return json({ ok: true });
}

Deno.serve(async (req: Request) => {
  const acao = new URL(req.url).searchParams.get("comercial");
  if (acao !== null) return comercial(req, acao);

  const origem = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { status: ORIGENS.includes(origem ?? "") ? 204 : 403, headers: cabecalhos(origem) });
  }
  if (req.method !== "POST") return resposta({ erro: "metodo" }, 405, origem);
  if (!origem || !ORIGENS.includes(origem)) return resposta({ erro: "origem" }, 403, origem);

  const bruto = await req.text();
  if (bruto.length > TAMANHO_MAXIMO) return resposta({ erro: "tamanho" }, 413, origem);

  let corpo: Record<string, unknown>;
  try {
    const j = JSON.parse(bruto);
    if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("formato");
    corpo = j;
  } catch {
    return resposta({ erro: "json" }, 400, origem);
  }

  // Campo-isca: invisível para pessoas; robô que preenche recebe "ok" e nada é gravado.
  if (typeof corpo.website === "string" && corpo.website.trim() !== "") {
    console.log("isca_preenchida");
    return resposta({ ok: true }, 200, origem);
  }

  const { lead, erro } = valida(corpo);
  if (!lead) return resposta({ erro: "campo_invalido", campo: erro }, 400, origem);

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "sem-ip";
  const ipHash = await sha256(PIMENTA + "|" + ip);
  const dezMin = new Date(Date.now() - 10 * 60 * 1000).toISOString();

  const [porIp, geral, repetido] = await Promise.all([
    supabase.from("site_leads").select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash).gte("criado_em", dezMin),
    supabase.from("site_leads").select("id", { count: "exact", head: true })
      .gte("criado_em", dezMin),
    supabase.from("site_leads").select("id").eq("whatsapp", lead.whatsapp)
      .eq("formulario", lead.formulario).gte("criado_em", dezMin).limit(1),
  ]);
  if (porIp.error || geral.error || repetido.error) {
    console.error("consulta_falhou", porIp.error ?? geral.error ?? repetido.error);
    return resposta({ erro: "indisponivel" }, 503, origem);
  }
  // Clique duplo ou reenvio do mesmo pedido: já está gravado, responde ok sem duplicar.
  if (repetido.data && repetido.data.length > 0) return resposta({ ok: true, repetido: true }, 200, origem);
  if ((porIp.count ?? 0) >= LIMITE_POR_IP || (geral.count ?? 0) >= LIMITE_GERAL) {
    return resposta({ erro: "muitos_envios" }, 429, origem);
  }

  const quando = new Date();
  const { data: novo, error: erroGravar } = await supabase.from("site_leads").insert({
    ...lead,
    consentimento_em: quando.toISOString(),
    ip_hash: ipHash,
  }).select("id").single();

  if (erroGravar || !novo) {
    console.error("gravar_falhou", erroGravar);
    return resposta({ erro: "gravar" }, 500, origem);
  }

  const aviso = await avisaPorEmail(lead, novo.id, quando);
  const { error: erroAviso } = await supabase.from("site_leads")
    .update({ aviso_email: aviso, aviso_email_em: new Date().toISOString() })
    .eq("id", novo.id);
  if (erroAviso) console.error("marcar_aviso_falhou", erroAviso);

  // Só o pedido novo leva o id: com ele, a página de obrigado oferece a escolha do horário.
  return resposta({ ok: true, id: novo.id }, 200, origem);
});
