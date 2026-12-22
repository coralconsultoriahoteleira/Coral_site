"""Gera as páginas do site v9 a partir de _src/.

Uso: python _src/build.py   (a partir da pasta v9)

Cada página em _src/paginas/ começa com um bloco <!--META {json} -->.
O gerador monta <head> (title, description, canonical, Open Graph, Twitter,
JSON-LD), cabeçalho, rodapé, migalhas e formulários, e grava o HTML final.
O FAQPage é extraído das perguntas visíveis da própria página, para o
schema nunca divergir do que está na tela.
"""
import html
import json
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(RAIZ, "_src")
BASE = "https://www.consultoriacoral.com.br"
SLOGAN = "Você cuida dos hóspedes. A Coral cuida das vendas."
WA_PADRAO = "Olá! Vim pelo site da Coral e quero conversar sobre a minha hospedagem."
BOTAO_FORM = {
    "consultoria": "Pedir o diagnóstico sem custo",
    "tech": "Quero ver a Carol na minha hospedagem",
    "contato": "Enviar pedido de contato",
}


def ler(*p):
    with open(os.path.join(SRC, *p), encoding="utf-8") as f:
        return f.read()


ORG_ID = BASE + "/#organizacao"
SITE_ID = BASE + "/#site"


def schema_base(meta, url):
    blocos = {
        "organizacao": {
            "@type": "Organization", "@id": ORG_ID,
            "name": "Coral Consultoria Hoteleira", "url": BASE + "/",
            "logo": {"@type": "ImageObject", "url": BASE + "/assets/img/coral-simbolo.png"},
            "email": "atendimento@consultoriacoral.com.br",
            "sameAs": ["https://www.instagram.com/consultoriacoral/",
                       "https://www.linkedin.com/company/coral-consultoria-hoteleira/"],
            "description": "Consultoria hoteleira para pousadas e hotéis de pequeno e médio porte: um especialista dedicado cuida do preço da diária, dos canais de venda, das campanhas e da venda direta. Também oferece a Carol, chatbot de WhatsApp com CRM para hospedagens.",
            "areaServed": {"@type": "Country", "name": "Brasil"},
            "knowsAbout": ["Consultoria hoteleira", "Revenue management", "Gestão de receita hoteleira",
                           "Precificação de diárias", "Gestão de canais de venda", "Booking.com", "Decolar",
                           "Venda direta para pousadas", "Chatbot de WhatsApp para hotéis", "CRM para hotelaria"],
            "contactPoint": [
                {"@type": "ContactPoint", "name": "Coral Consultoria", "telephone": "+55-81-99135-1085",
                 "email": "atendimento@consultoriacoral.com.br", "contactType": "sales", "areaServed": "BR", "availableLanguage": ["pt-BR"]},
                {"@type": "ContactPoint", "name": "Coral Tech", "telephone": "+55-81-99242-4331",
                 "email": "tech@consultoriacoral.com.br", "contactType": "sales", "areaServed": "BR", "availableLanguage": ["pt-BR"]}],
        },
        "site": {"@type": "WebSite", "@id": SITE_ID, "name": "Coral Consultoria Hoteleira",
                 "url": BASE + "/", "inLanguage": "pt-BR", "publisher": {"@id": ORG_ID}},
        "servico-consultoria": [
            {"@type": "ProfessionalService", "@id": BASE + "/#consultoria",
             "name": "Coral Consultoria Hoteleira", "url": BASE + "/",
             "image": BASE + "/assets/img/og-consultoria.jpg",
             "telephone": "+55 81 99135-1085", "email": "atendimento@consultoriacoral.com.br",
             "areaServed": {"@type": "Country", "name": "Brasil"},
             "description": "Consultoria hoteleira e gestão de receita para pousadas e hotéis de pequeno e médio porte, com especialista dedicado."},
            {"@type": "Service", "@id": BASE + "/#servico",
             "name": "Consultoria hoteleira e gestão de receita",
             "serviceType": "Consultoria hoteleira", "provider": {"@id": ORG_ID},
             "areaServed": {"@type": "Country", "name": "Brasil"},
             "audience": {"@type": "BusinessAudience", "name": "Pousadas e hotéis de pequeno e médio porte"},
             "description": "Especialista dedicado acompanha diariamente preço da diária, canais de venda, comissão, venda direta e campanhas da hospedagem."},
        ],
        "servico-tech": {
            "@type": "Service", "@id": BASE + "/coral-tech/#servico",
            "name": "Carol: chatbot de WhatsApp e CRM para pousadas e hotéis",
            "serviceType": "Atendimento automático por WhatsApp para hospedagens",
            "provider": {"@id": ORG_ID}, "areaServed": {"@type": "Country", "name": "Brasil"},
            "telephone": "+55 81 99242-4331", "email": "tech@consultoriacoral.com.br",
            "availableLanguage": ["pt-BR", "es", "en"],
            "description": "Atendente digital que responde o WhatsApp 24 horas, consulta preço e vagas reais no sistema da hospedagem, envia o link de reserva e registra tudo no CRM.",
        },
    }
    grafo = []
    for chave in meta.get("schema", []):
        if chave == "faq":
            continue
        b = blocos.get(chave)
        if isinstance(b, list):
            grafo.extend(b)
        elif b:
            grafo.append(b)
    pagina = {"@type": meta.get("tipo_pagina", "WebPage"), "@id": url + "#pagina", "url": url,
              "name": meta["titulo"], "description": meta["descricao"], "inLanguage": "pt-BR",
              "isPartOf": {"@id": SITE_ID}, "about": {"@id": ORG_ID}}
    if meta.get("migalhas"):
        pagina["breadcrumb"] = {"@id": url + "#migalhas"}
    grafo.append(pagina)
    return grafo


def texto_puro(trecho):
    t = re.sub(r"<[^>]+>", " ", trecho)
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


def faq_schema(conteudo, url):
    itens = re.findall(r"<summary>(.*?)</summary>\s*<div class=\"resposta\">(.*?)</div>", conteudo, re.S)
    if not itens:
        return None
    return {"@type": "FAQPage", "@id": url + "#perguntas", "mainEntity": [
        {"@type": "Question", "name": texto_puro(q),
         "acceptedAnswer": {"@type": "Answer", "text": texto_puro(a)}} for q, a in itens]}


def migalhas(meta, url):
    itens = meta.get("migalhas")
    if not itens:
        return "", None
    lis = []
    lista = []
    for i, (nome, caminho) in enumerate(itens, 1):
        ultimo = i == len(itens)
        if ultimo:
            lis.append(f'<li><span aria-current="page">{nome}</span></li>')
        else:
            lis.append(f'<li><a href="{caminho}">{nome}</a></li>')
        lista.append({"@type": "ListItem", "position": i, "name": nome, "item": BASE + caminho})
    html_m = '<nav class="migalhas" aria-label="Você está em"><ol>' + "".join(lis) + "</ol></nav>"
    return html_m, {"@type": "BreadcrumbList", "@id": url + "#migalhas", "itemListElement": lista}


def montar(arquivo):
    bruto = ler("paginas", arquivo)
    m = re.match(r"\s*<!--META(.*?)-->", bruto, re.S)
    meta = json.loads(m.group(1))
    corpo = bruto[m.end():]
    url = BASE + meta["caminho"]
    chave = meta["chave"]

    topo = ler("partes", "topo.html")
    for k in ["consultoria", "tech", "sobre", "contato"]:
        topo = topo.replace("{{atual:%s}}" % k, ' aria-current="page"' if k == chave else "")
    topo = topo.replace("{{wa-topo}}", html.escape(meta.get("wa_topo", WA_PADRAO), quote=True))
    rodape = ler("partes", "rodape.html")

    def form(mo):
        origem = mo.group(1)
        return ler("partes", "formulario.html").replace("{{origem}}", origem).replace("{{botao}}", BOTAO_FORM[origem])
    corpo = re.sub(r"\{\{formulario:(\w+)\}\}", form, corpo)
    if "{{quadro}}" in corpo:
        corpo = corpo.replace("{{quadro}}", ler("partes", "quadro.html"))

    html_m, schema_m = migalhas(meta, url)
    corpo = corpo.replace("{{migalhas}}", html_m)

    doc_corpo = (topo + corpo + rodape).replace("{{slogan}}", SLOGAN)

    grafo = schema_base(meta, url)
    if schema_m:
        grafo.append(schema_m)
    if "faq" in meta.get("schema", []):
        f = faq_schema(corpo, url)
        if f:
            grafo.append(f)
    jsonld = json.dumps({"@context": "https://schema.org", "@graph": grafo}, ensure_ascii=False, indent=1)

    og = BASE + meta.get("og", "/assets/img/og-consultoria.jpg")
    og_alt = html.escape(meta.get("og_alt", meta["titulo"]), quote=True)
    titulo = html.escape(meta["titulo"])
    desc = html.escape(meta["descricao"], quote=True)
    robots = meta.get("robots", "index, follow, max-image-preview:large")
    css_extra = "".join(f'\n<link rel="stylesheet" href="{c}" />' for c in meta.get("css", []))
    js_extra = "".join(f'\n<script src="{j}" defer></script>' for j in meta.get("js", []))
    canonical = f'\n<link rel="canonical" href="{url}" />' if not meta.get("sem_canonical") else ""

    doc = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{titulo}</title>
<meta name="description" content="{desc}" />{canonical}
<meta name="robots" content="{robots}" />
<meta name="theme-color" content="#071C33" />
<meta property="og:type" content="website" />
<meta property="og:locale" content="pt_BR" />
<meta property="og:site_name" content="Coral Consultoria Hoteleira" />
<meta property="og:title" content="{titulo}" />
<meta property="og:description" content="{desc}" />
<meta property="og:url" content="{url}" />
<meta property="og:image" content="{og}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="{og_alt}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="{titulo}" />
<meta name="twitter:description" content="{desc}" />
<meta name="twitter:image" content="{og}" />
<meta name="twitter:image:alt" content="{og_alt}" />
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="icon" href="/favicon.png" type="image/png" sizes="192x192" />
<link rel="manifest" href="/site.webmanifest" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="preload" href="/assets/fonts/instrument-sans-var.woff2" as="font" type="font/woff2" crossorigin />
<link rel="preload" href="/assets/fonts/source-serif-4-600.woff2" as="font" type="font/woff2" crossorigin />
{meta.get("preload", "")}
<link rel="stylesheet" href="/assets/css/site.css" />{css_extra}
<script>document.documentElement.classList.add('js');setTimeout(function(){{if(!window.CORAL)document.documentElement.classList.remove('js')}},3000);</script>
<script type="application/ld+json">
{jsonld}
</script>
</head>
<body data-pagina="{chave}">
{doc_corpo}
<script src="/assets/js/site.js" defer></script>{js_extra}
</body>
</html>
"""
    destino = os.path.join(RAIZ, meta["saida"])
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    with open(destino, "w", encoding="utf-8", newline="\n") as f:
        f.write(doc)
    restos = re.findall(r"\{\{[^}]+\}\}", doc)
    print(f"{meta['saida']:<40} {len(doc)//1024:>4} KB  title={len(meta['titulo'])}  desc={len(meta['descricao'])}" + (f"  PENDENTE {restos}" if restos else ""))


if __name__ == "__main__":
    for nome in sorted(os.listdir(os.path.join(SRC, "paginas"))):
        if nome.endswith(".html"):
            montar(nome)
