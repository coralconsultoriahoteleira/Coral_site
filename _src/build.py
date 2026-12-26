"""Gera as páginas do site v9 a partir de _src/.

Uso: python _src/build.py   (a partir da pasta v9)

Cada página em _src/paginas/ começa com um bloco <!--META {json} -->.
O gerador monta <head> (title, description, canonical, Open Graph, Twitter,
JSON-LD), cabeçalho, rodapé, migalhas e formulários, e grava o HTML final.
O FAQPage é extraído das perguntas visíveis da própria página, para o
schema nunca divergir do que está na tela.

Artigo do blog: um arquivo _src/blog/<endereco>.html, só com letras minúsculas
sem acento, números e hífen no nome. Ele vira /blog/<endereco>/. Formato:

    <!--META
    {
      "titulo": "Como encher a pousada fora do feriado",
      "descricao": "Uma ou duas frases, para o Google e para a lista do blog.",
      "data": "2027-01-12",
      "peca": 12
    }
    -->
    <p>Texto em HTML: p, h2, h3, ul, ol, table, img, a.</p>

O título vira o h1; o texto começa direto no primeiro parágrafo. "peca" é o
número da peça no painel e vai no convite do fim (utm_content=peca-12).
Opcionais: "atualizado" (data da última revisão), "og" (imagem de 1200x630,
com o caminho no site) e "og_alt". Data, convite, dados para o Google, lista do
blog e sitemap.xml saem sozinhos. A pasta blog/ é refeita a cada vez: apagar o
arquivo do artigo tira a página. Sem nenhum artigo, o blog não aparece no site.
"""
import html
import json
import os
import re
import shutil
from datetime import date

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(RAIZ, "_src")
BASE = "https://www.consultoriacoral.com.br"
SLOGAN = "Você cuida dos hóspedes. A Coral cuida das vendas."
OG_PADRAO = "/assets/img/og-consultoria.jpg"
WA_PADRAO = "Olá! Vim pelo site da Coral e quero conversar sobre a minha hospedagem."
BOTAO_FORM = {
    "consultoria": "Pedir o diagnóstico sem custo",
    "tech": "Quero ver a Carol na minha hospedagem",
    "contato": "Enviar pedido de contato",
}


def ler(*p):
    with open(os.path.join(SRC, *p), encoding="utf-8") as f:
        return f.read()


# Os números de WhatsApp moram só em assets/js/site.js (linha "whatsapp:").
with open(os.path.join(RAIZ, "assets", "js", "site.js"), encoding="utf-8") as _f:
    NUMEROS = dict(re.findall(r"(\w+): '(\d+)'", re.search(r"whatsapp: \{(.*?)\}", _f.read())[1]))


def fone(linha):
    """5581999998888 -> 81 99999-8888"""
    n = NUMEROS[linha][2:]
    return f"{n[:2]} {n[2:-4]}-{n[-4:]}"


def poe_numeros(texto):
    for linha, numero in NUMEROS.items():
        ddd, resto = fone(linha).split(" ")
        texto = (texto.replace("{{wa:%s}}" % linha, "https://wa.me/" + numero)
                 .replace("{{fone:%s}}" % linha, fone(linha)).replace("{{fone-br:%s}}" % linha, f"({ddd}) {resto}"))
    return texto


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
                {"@type": "ContactPoint", "name": "Coral Consultoria", "telephone": "+55-" + fone("consultoria").replace(" ", "-"),
                 "email": "atendimento@consultoriacoral.com.br", "contactType": "sales", "areaServed": "BR", "availableLanguage": ["pt-BR"]},
                {"@type": "ContactPoint", "name": "Coral Tech", "telephone": "+55-" + fone("tech").replace(" ", "-"),
                 "email": "tech@consultoriacoral.com.br", "contactType": "sales", "areaServed": "BR", "availableLanguage": ["pt-BR"]}],
        },
        "site": {"@type": "WebSite", "@id": SITE_ID, "name": "Coral Consultoria Hoteleira",
                 "url": BASE + "/", "inLanguage": "pt-BR", "publisher": {"@id": ORG_ID}},
        "servico-consultoria": [
            {"@type": "ProfessionalService", "@id": BASE + "/#consultoria",
             "name": "Coral Consultoria Hoteleira", "url": BASE + "/",
             "image": BASE + "/assets/img/og-consultoria.jpg",
             "telephone": "+55 " + fone("consultoria"), "email": "atendimento@consultoriacoral.com.br",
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
            "telephone": "+55 " + fone("tech"), "email": "tech@consultoriacoral.com.br",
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
    if meta.get("artigo"):
        grafo.append({"@type": "BlogPosting", "@id": url + "#artigo", "headline": meta["h1"],
                      "description": meta["descricao"], "image": BASE + meta.get("og", OG_PADRAO),
                      "datePublished": meta["data"], "dateModified": meta["atualizado"], "inLanguage": "pt-BR",
                      "mainEntityOfPage": {"@id": url + "#pagina"}, "publisher": {"@id": ORG_ID},
                      "author": {"@type": "Organization", "@id": ORG_ID, "name": "Coral Consultoria Hoteleira", "url": BASE + "/"}})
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
            lis.append(f'<li><span aria-current="page">{html.escape(nome)}</span></li>')
        else:
            lis.append(f'<li><a href="{caminho}">{html.escape(nome)}</a></li>')
        lista.append({"@type": "ListItem", "position": i, "name": nome, "item": BASE + caminho})
    html_m = '<nav class="migalhas" aria-label="Você está em"><ol>' + "".join(lis) + "</ol></nav>"
    return html_m, {"@type": "BreadcrumbList", "@id": url + "#migalhas", "itemListElement": lista}


def abrir(pasta, arquivo):
    bruto = ler(pasta, arquivo)
    m = re.match(r"\s*<!--META(.*?)-->", bruto, re.S)
    return json.loads(m.group(1)), bruto[m.end():]


MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split()


def data_br(iso):
    d = date.fromisoformat(iso)
    return f"{d.day}{'º' if d.day == 1 else ''} de {MESES[d.month - 1]} de {d.year}"


def artigos():
    """Os artigos de _src/blog/, do mais novo para o mais antigo, prontos para montar()."""
    pasta, lista = os.path.join(SRC, "blog"), []
    for nome in sorted(os.listdir(pasta)) if os.path.isdir(pasta) else []:
        if not nome.endswith(".html"):
            continue
        endereco = nome[:-5]
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", endereco):
            raise SystemExit(f"_src/blog/{nome}: o nome só leva letras minúsculas sem acento, números e hífen")
        meta, texto = abrir("blog", nome)
        titulo, caminho = meta["titulo"], f"/blog/{endereco}/"
        meta = {"og_alt": titulo, "atualizado": meta["data"], **meta, "artigo": True, "h1": titulo,
                "titulo": titulo + " | Coral", "saida": f"blog/{endereco}/index.html", "caminho": caminho, "chave": "blog",
                "migalhas": [["Início", "/"], ["Blog", "/blog/"], [titulo, caminho]], "schema": ["organizacao", "site"]}
        corpo = ler("partes", "artigo.html")
        for k, v in {"titulo": html.escape(titulo), "data": meta["data"], "data-br": data_br(meta["data"]),
                     "peca": str(int(meta["peca"])), "texto": texto.strip()}.items():
            corpo = corpo.replace("{{%s}}" % k, v)
        lista.append((meta, corpo))
    return sorted(lista, key=lambda a: a[0]["data"], reverse=True)


def cartoes(lista):
    return "\n".join(
        f'        <a href="{m["caminho"]}"><strong>{html.escape(m["h1"])}</strong>{html.escape(m["descricao"])}'
        f'<br /><time class="nota" datetime="{m["data"]}">{data_br(m["data"])}</time></a>' for m, _ in lista)


def sitemap(metas):
    urls = "".join(f"  <url><loc>{BASE}{m['caminho']}</loc><lastmod>{m['atualizado']}</lastmod></url>\n"
                   for m in metas if "noindex" not in m.get("robots", ""))
    gravar("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n'
           f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n')


def gravar(saida, texto):
    destino = os.path.join(RAIZ, saida)
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    with open(destino, "w", encoding="utf-8", newline="\n") as f:
        f.write(texto)


def montar(meta, corpo, tem_blog):
    url = BASE + meta["caminho"]
    chave = meta["chave"]

    topo = ler("partes", "topo.html")
    for k in ["consultoria", "tech", "sobre", "blog", "contato"]:
        topo = topo.replace("{{atual:%s}}" % k, ' aria-current="page"' if k == chave else "")
    topo = topo.replace("{{wa-topo}}", html.escape(meta.get("wa_topo", WA_PADRAO), quote=True))
    rodape = ler("partes", "rodape.html")
    if not tem_blog:
        topo, rodape = (re.sub(r'.*href="/blog/".*\n', "", p) for p in (topo, rodape))

    def form(mo):
        origem = mo.group(1)
        return ler("partes", "formulario.html").replace("{{origem}}", origem).replace("{{botao}}", BOTAO_FORM[origem])
    corpo = re.sub(r"\{\{formulario:(\w+)\}\}", form, corpo)
    if "{{quadro}}" in corpo:
        corpo = corpo.replace("{{quadro}}", ler("partes", "quadro.html"))

    html_m, schema_m = migalhas(meta, url)
    corpo = corpo.replace("{{migalhas}}", html_m)

    doc_corpo = poe_numeros((topo + corpo + rodape).replace("{{slogan}}", SLOGAN))

    grafo = schema_base(meta, url)
    if schema_m:
        grafo.append(schema_m)
    if "faq" in meta.get("schema", []):
        f = faq_schema(corpo, url)
        if f:
            grafo.append(f)
    jsonld = json.dumps({"@context": "https://schema.org", "@graph": grafo}, ensure_ascii=False, indent=1).replace("</", "<\\/")

    og = BASE + meta.get("og", OG_PADRAO)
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
<meta property="og:type" content="{'article' if meta.get('artigo') else 'website'}" />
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
    gravar(meta["saida"], doc)
    restos = re.findall(r"\{\{[^}]+\}\}", doc)
    print(f"{meta['saida']:<40} {len(doc)//1024:>4} KB  title={len(meta['titulo'])}  desc={len(meta['descricao'])}" + (f"  PENDENTE {restos}" if restos else ""))


if __name__ == "__main__":
    blog = artigos()
    paginas = [abrir("paginas", n) for n in sorted(os.listdir(os.path.join(SRC, "paginas"))) if n.endswith(".html")]
    if blog:
        for meta, corpo in paginas:
            if meta["chave"] == "blog":
                meta["atualizado"] = max(m["atualizado"] for m, _ in blog)
        paginas = [(m, c.replace("{{artigos}}", cartoes(blog))) for m, c in paginas] + blog
    else:
        paginas = [p for p in paginas if p[0]["chave"] != "blog"]
    shutil.rmtree(os.path.join(RAIZ, "blog"), ignore_errors=True)
    for meta, corpo in paginas:
        montar(meta, corpo, bool(blog))
    sitemap([m for m, _ in paginas])
    gravar("llms.txt", poe_numeros(ler("partes", "llms.txt")))
