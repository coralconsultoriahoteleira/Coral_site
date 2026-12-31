/* ==========================================================================
   Coral · site v9 — comportamento compartilhado
   Seções: configuração · medição e consentimento · WhatsApp com origem ·
   cabeçalho · revelação · carrossel · abas · marcas · calculadora ·
   formulário · diálogo
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- Configuração ---------- */
  var CORAL = window.CORAL = {
    // Um número por área: Consultoria e Coral Tech (Carol). Na página da Coral Tech
    // o padrão é o da Tech; data-wa-linha num link força uma das duas.
    // É o único lugar com os números: o _src/build.py lê esta linha e a leva para as
    // páginas. Para trocar, mude aqui e rode o build.
    whatsapp: { consultoria: '5581991351085', tech: '5581992424331' },
    // Destino do formulário: Edge Function site-lead (Supabase), que grava em
    // site_leads e avisa o time por e-mail. Fonte em _src/funcoes/site-lead.
    leadEndpoint: 'https://ysjfexcqbwsxwksyevwt.supabase.co/functions/v1/site-lead',
    // Onde quem acabou de pedir escolhe o horário da reunião; no fim vai o id do pedido.
    escolher: 'https://painel.consultoriacoral.com.br/comercial-publico/escolher/',
    analytics: {
      ga4: 'G-N1H80STR33',
      ads: 'AW-18394296607',
      clarity: 'xneyxfmval',
      // Número do pixel da Meta (Gerenciador de Eventos). Vazio, nada da Meta carrega. É o único lugar com ele.
      metaPixel: '',
      // Funil próprio da Coral (Supabase), o mesmo tracking.js do site atual.
      funil: {
        src: '/assets/js/tracking.js',
        hotel: 'Coral',
        endpoint: 'https://ysjfexcqbwsxwksyevwt.supabase.co/functions/v1/track',
        token: '0f04c46893f24ee88f7f2946d59aa445bdb49a5c40bf40d2a60640eb0806dc85'
      },
      // Só carrega medição no domínio de produção: o protótipo local não suja os dados.
      hosts: ['www.consultoriacoral.com.br', 'consultoriacoral.com.br']
    }
  };

  var reduzMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pagina = document.body.getAttribute('data-pagina') || 'site';
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }

  /* ---------- Medição ---------- */
  window.dataLayer = window.dataLayer || [];
  function track(evento, params) {
    var dados = Object.assign({ pagina: pagina }, origem(), params || {});
    window.dataLayer.push(Object.assign({ event: evento }, dados));
    if (typeof window.gtag === 'function') window.gtag('event', evento, dados);
  }
  CORAL.track = track;

  /* Origem da visita (UTM, gclid, fbclid) — guardada na sessão, sem dado pessoal */
  var CHAVES_ORIGEM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid'];
  (function guardaOrigem() {
    try {
      var q = new URLSearchParams(location.search), o = {}, achou = false;
      CHAVES_ORIGEM.forEach(function (k) { if (q.get(k)) { o[k] = q.get(k).slice(0, /clid$/.test(k) ? 500 : 80); achou = true; } });
      if (!achou && !sessionStorage.getItem('coral_origem') && document.referrer) {
        var host = new URL(document.referrer).hostname;
        if (host && host !== location.hostname && host.indexOf('consultoriacoral') === -1) { o.utm_source = host; o.utm_medium = 'referral'; achou = true; }
      }
      if (achou) sessionStorage.setItem('coral_origem', JSON.stringify(o));
    } catch (e) { /* sessionStorage indisponível: segue sem origem */ }
  })();
  function origem() {
    try { return JSON.parse(sessionStorage.getItem('coral_origem')) || {}; } catch (e) { return {}; }
  }
  CORAL.origem = origem;

  /* ---------- Consentimento (LGPD): nada de medição antes do aceite ---------- */
  var CHAVE_CONSENT = 'coral_consentimento_v1';
  function leConsent() { try { return JSON.parse(localStorage.getItem(CHAVE_CONSENT)); } catch (e) { return null; } }
  function gravaConsent(c) {
    c.data = new Date().toISOString();
    try { localStorage.setItem(CHAVE_CONSENT, JSON.stringify(c)); } catch (e) {}
    aplicaConsent(c);
  }
  var medicaoCarregada = false;
  function carregaScript(src) { var s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); }
  // Pixel da Meta: só para quem aceitou tudo, só na página de obrigado, que não tem formulário, e uma vez por pedido novo.
  // Leva o número do pedido como identificador e nada da pessoa.
  function avisaMeta(c) {
    var numero = CORAL.analytics.metaPixel, id = '';
    if (!numero || !c || !c.marketing || pagina !== 'obrigado') return;
    if (CORAL.analytics.hosts.indexOf(location.hostname) === -1) return;
    try { id = sessionStorage.getItem('coral_lead') || ''; sessionStorage.removeItem('coral_lead'); } catch (e) { return; }
    if (!/^[0-9a-f-]{36}$/.test(id)) return;
    // O clique no anúncio chegou em outra página: o cookie da Meta guarda o código dele. Com 500 letras, veio cortado.
    var clique = origem().fbclid || '';
    if (/^[\w-]+$/.test(clique) && clique.length < 500 && document.cookie.indexOf('.' + clique) === -1) {
      document.cookie = '_fbc=fb.1.' + Date.now() + '.' + clique + '; path=/; max-age=7776000; SameSite=Lax; Secure';
    }
    var f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
    window._fbq = f; f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
    carregaScript('https://connect.facebook.net/en_US/fbevents.js');
    f('set', 'autoConfig', false, numero);   // sem o envio automático de cliques e dados da página
    f('init', numero);
    f('track', 'Lead', {}, { eventID: id });
  }
  function aplicaConsent(c) {
    avisaMeta(c);
    if (!c || medicaoCarregada) return;
    if (CORAL.analytics.hosts.indexOf(location.hostname) === -1) return;
    if (!c.estatistica && !c.marketing) return;
    medicaoCarregada = true;
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      analytics_storage: c.estatistica ? 'granted' : 'denied',
      ad_storage: c.marketing ? 'granted' : 'denied',
      ad_user_data: c.marketing ? 'granted' : 'denied',
      ad_personalization: c.marketing ? 'granted' : 'denied'
    });
    window.gtag('js', new Date());
    carregaScript('https://www.googletagmanager.com/gtag/js?id=' + CORAL.analytics.ga4);
    if (c.estatistica) {
      window.gtag('config', CORAL.analytics.ga4);
      (function (c2, l, a, r, i) {
        c2[a] = c2[a] || function () { (c2[a].q = c2[a].q || []).push(arguments); };
        var t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
        l.head.appendChild(t);
      })(window, document, 'clarity', 'script', CORAL.analytics.clarity);
      var f = CORAL.analytics.funil, t = document.createElement('script');
      t.src = f.src; t.setAttribute('data-hotel', f.hotel);
      t.setAttribute('data-endpoint', f.endpoint); t.setAttribute('data-token', f.token);
      document.body.appendChild(t);
    }
    if (c.marketing) window.gtag('config', CORAL.analytics.ads);
  }
  function montaAvisoCookies() {
    var caixa = $('#cookies');
    if (!caixa) return;
    var atual = leConsent();
    if (!atual) caixa.hidden = false; else aplicaConsent(atual);
    caixa.addEventListener('click', function (e) {
      var b = e.target.closest('[data-consent]');
      if (!b) return;
      var tipo = b.getAttribute('data-consent');
      gravaConsent({ estatistica: tipo === 'todos', marketing: tipo === 'todos' });
      caixa.hidden = true;
    });
    $$('[data-abre-cookies]').forEach(function (b) {
      b.addEventListener('click', function () { caixa.hidden = false; var p = $('[data-consent]', caixa); if (p) p.focus(); });
    });
  }

  /* ---------- WhatsApp com origem (sem dado pessoal na URL) ---------- */
  function linkWhats(msg, local, linha) {
    linha = linha || (pagina === 'tech' ? 'tech' : 'consultoria');
    var o = origem(), partes = [];
    // fonte/meio/campanha/conteudo. O conteúdo (peca-12) fica sempre na quarta posição.
    if (o.utm_content) partes = [o.utm_source || '-', o.utm_medium || '-', o.utm_campaign || '-', o.utm_content];
    else partes = [o.utm_source, o.utm_medium, o.utm_campaign].filter(Boolean);
    var codigo = '[' + pagina + ':' + local + (partes.length ? ' · ' + partes.join('/') : '') + ']';
    return 'https://wa.me/' + (CORAL.whatsapp[linha] || CORAL.whatsapp.consultoria) + '?text=' + encodeURIComponent(msg + '\n\n' + codigo);
  }
  CORAL.linkWhats = linkWhats;
  function montaWhats() {
    $$('a[data-wa]').forEach(function (a) {
      var local = a.getAttribute('data-wa');
      var msg = a.getAttribute('data-wa-msg') || 'Olá! Vim pelo site da Coral e quero conversar sobre a minha hospedagem.';
      a.href = linkWhats(msg, local, a.getAttribute('data-wa-linha'));
      a.target = '_blank';
      a.rel = 'noopener';
      a.addEventListener('click', function () { track('whatsapp_click', { local: local }); });
    });
  }

  /* ---------- Cabeçalho e menu móvel ---------- */
  function montaCabecalho() {
    var topo = $('.topo');
    if (topo) {
      var marca = function () { topo.classList.toggle('rolou', window.scrollY > 8); };
      window.addEventListener('scroll', marca, { passive: true }); marca();
    }
    var botao = $('.menu-botao'), menu = $('#menu-movel');
    if (!botao || !menu) return;
    function fecha() { botao.setAttribute('aria-expanded', 'false'); menu.hidden = true; botao.querySelector('.menu-botao-texto').textContent = 'Menu'; }
    botao.addEventListener('click', function () {
      var aberto = botao.getAttribute('aria-expanded') === 'true';
      if (aberto) { fecha(); return; }
      botao.setAttribute('aria-expanded', 'true'); menu.hidden = false;
      botao.querySelector('.menu-botao-texto').textContent = 'Fechar';
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { fecha(); botao.focus(); } });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', fecha); });
  }

  /* ---------- Revelação discreta de seção ---------- */
  function montaRevelacao() {
    var itens = $$('.reveal');
    if (reduzMovimento || !('IntersectionObserver' in window)) { itens.forEach(function (i) { i.classList.add('visivel'); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('visivel'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    itens.forEach(function (i) { io.observe(i); });
  }

  /* ---------- Carrossel acessível: 12s, pausa em hover/foco, teclado, aria-live ---------- */
  function Carrossel(raiz) {
    var cenas = $$('.cena', raiz), pontos = $$('.ponto', raiz);
    var contador = $('.contador', raiz), barra = $('.progresso span', raiz);
    var vivo = $('.carrossel-vivo', raiz), botaoPausa = $('[data-pausa]', raiz);
    var duracao = (parseInt(raiz.getAttribute('data-duracao'), 10) || 12) * 1000;
    var atual = 0, timer = null, inicio = 0, restante = duracao;
    var pausadoPeloUsuario = reduzMovimento, suspenso = false;
    raiz.style.setProperty('--duracao', duracao / 1000 + 's');

    var primeira = true;
    function mostra(i, anunciar) {
      // A primeira cena já chega visível; a animação de entrada fica para as trocas
      if (primeira) primeira = false; else raiz.classList.add('trocou');
      atual = (i + cenas.length) % cenas.length;
      cenas.forEach(function (c, k) { c.classList.toggle('ativa', k === atual); c.setAttribute('aria-hidden', k === atual ? 'false' : 'true'); });
      pontos.forEach(function (p, k) { p.setAttribute('aria-current', k === atual ? 'true' : 'false'); });
      if (contador) contador.textContent = String(atual + 1).padStart(2, '0') + ' / ' + String(cenas.length).padStart(2, '0');
      if (vivo && anunciar) vivo.textContent = (atual + 1) + ' de ' + cenas.length + ': ' + $('h1, h2, h3', cenas[atual]).textContent;
      reinicia();
    }
    function para() { clearTimeout(timer); timer = null; }
    function reinicia() {
      para(); restante = duracao;
      if (barra) { raiz.classList.remove('rodando'); void barra.offsetWidth; }
      agenda();
    }
    function agenda() {
      if (pausadoPeloUsuario || suspenso) { raiz.classList.add('pausado'); return; }
      raiz.classList.remove('pausado'); raiz.classList.add('rodando');
      inicio = Date.now();
      timer = setTimeout(function () { mostra(atual + 1, false); }, restante);
    }
    function suspende() {
      if (suspenso) return; suspenso = true;
      if (timer) { restante -= Date.now() - inicio; para(); }
      raiz.classList.add('pausado');
    }
    var imagensPedidas = false;
    function retoma() {
      // Ao entrar na tela, pede as imagens das outras cenas para a troca não piscar
      if (!imagensPedidas) { imagensPedidas = true; $$('img[loading="lazy"]', raiz).forEach(function (i) { i.loading = 'eager'; }); }
      if (!suspenso) return; suspenso = false; agenda();
    }
    function atualizaBotaoPausa() {
      if (!botaoPausa) return;
      botaoPausa.setAttribute('aria-label', pausadoPeloUsuario ? 'Reproduzir cenas automaticamente' : 'Pausar troca automática de cenas');
      botaoPausa.innerHTML = pausadoPeloUsuario
        ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
    }

    $('[data-anterior]', raiz).addEventListener('click', function () { mostra(atual - 1, true); });
    $('[data-proximo]', raiz).addEventListener('click', function () { mostra(atual + 1, true); });
    pontos.forEach(function (p, k) { p.addEventListener('click', function () { mostra(k, true); }); });
    if (botaoPausa) botaoPausa.addEventListener('click', function () {
      pausadoPeloUsuario = !pausadoPeloUsuario; atualizaBotaoPausa();
      if (pausadoPeloUsuario) { para(); raiz.classList.add('pausado'); } else { restante = duracao; reinicia(); }
    });
    raiz.addEventListener('keydown', function (e) {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); mostra(atual + 1, true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); mostra(atual - 1, true); }
    });
    raiz.addEventListener('mouseenter', suspende);
    raiz.addEventListener('mouseleave', function () { if (!raiz.contains(document.activeElement)) retoma(); });
    raiz.addEventListener('focusin', suspende);
    raiz.addEventListener('focusout', function (e) { if (!raiz.contains(e.relatedTarget)) retoma(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) suspende(); else retoma(); });
    // Só roda quando está na tela
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) retoma(); else suspende(); }); }, { threshold: .25 }).observe(raiz);
      suspenso = true;
    }
    atualizaBotaoPausa();
    mostra(0, false);
  }

  /* ---------- Abas (padrão WAI-ARIA) ---------- */
  function montaAbas(lista) {
    var abas = $$('[role="tab"]', lista);
    function ativa(aba, foca) {
      abas.forEach(function (a) {
        var sel = a === aba;
        a.setAttribute('aria-selected', sel ? 'true' : 'false');
        a.tabIndex = sel ? 0 : -1;
        document.getElementById(a.getAttribute('aria-controls')).hidden = !sel;
      });
      if (foca) aba.focus();
      var ev = lista.getAttribute('data-evento');
      if (ev) track(ev, { aba: aba.textContent.trim() });
    }
    abas.forEach(function (a, i) {
      a.addEventListener('click', function () { ativa(a, false); });
      a.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowRight') n = abas[(i + 1) % abas.length];
        if (e.key === 'ArrowLeft') n = abas[(i - 1 + abas.length) % abas.length];
        if (e.key === 'Home') n = abas[0];
        if (e.key === 'End') n = abas[abas.length - 1];
        if (n) { e.preventDefault(); ativa(n, true); }
      });
    });
  }

  /* ---------- Marcas: cada logo é um botão que explica o que fazemos ali ---------- */
  function montaMarcas() {
    var detalhe = $('#marca-detalhe');
    if (!detalhe) return;
    var botoes = $$('.marca-btn');
    botoes.forEach(function (b) {
      b.addEventListener('click', function () {
        var aberto = b.getAttribute('aria-expanded') === 'true';
        botoes.forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
        if (aberto) { detalhe.hidden = true; return; }
        b.setAttribute('aria-expanded', 'true');
        $('h3', detalhe).textContent = b.getAttribute('data-nome');
        $('[data-tipo]', detalhe).textContent = b.getAttribute('data-tipo');
        $('[data-texto]', detalhe).textContent = b.getAttribute('data-texto');
        detalhe.style.setProperty('--marca-ativa', b.style.getPropertyValue('--marca'));
        detalhe.hidden = false;
        track('marca_click', { marca: b.getAttribute('data-nome') });
      });
    });
  }

  /* ---------- Calculadora de potencial (ganho com os canais que a hospedagem já usa) ---------- */
  function montaCalculadora() {
    var raiz = $('#calculadora-form');
    if (!raiz) return;
    var brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
    var campos = {
      quartos: { el: $('#c-quartos'), fmt: function (v) { return v + ' quartos'; } },
      diaria: { el: $('#c-diaria'), fmt: function (v) { return brl.format(v); } },
      ocupacao: { el: $('#c-ocupacao'), fmt: function (v) { return v + '%'; } },
      ota: { el: $('#c-ota'), fmt: function (v) { return v + '% das vendas'; } },
      comissao: { el: $('#c-comissao'), fmt: function (v) { return v + '%'; } }
    };
    var avisou = false;
    function calcula() {
      var v = {};
      Object.keys(campos).forEach(function (k) {
        v[k] = Number(campos[k].el.value);
        var out = document.querySelector('output[for="' + campos[k].el.id + '"]');
        if (out) out.textContent = campos[k].fmt(v[k]);
        campos[k].el.setAttribute('aria-valuetext', campos[k].fmt(v[k]));
      });
      var receita = v.quartos * 365 * (v.ocupacao / 100) * v.diaria;
      var comissao = receita * (v.ota / 100) * (v.comissao / 100);
      var diaria = receita * 0.05;                 // +5% na diária média, cobrando bem os dias de maior procura
      var ocupacaoNova = Math.min(v.ocupacao + 3, 92);  // +3 pontos de ocupação com campanhas nos dias fracos
      var ocupacao = v.quartos * 365 * ((ocupacaoNova - v.ocupacao) / 100) * v.diaria * 1.05;
      var direta = comissao * 0.15;                // 15% das reservas de plataforma vindo direto: a comissão fica no caixa
      var total = diaria + ocupacao + direta;
      $('#r-receita').textContent = brl.format(receita);
      $('#r-diaria').textContent = '+ ' + brl.format(diaria);
      $('#r-ocupacao').textContent = '+ ' + brl.format(ocupacao);
      $('#r-direta').textContent = '+ ' + brl.format(direta);
      $('#r-total').textContent = brl.format(total * 0.85) + ' a ' + brl.format(total * 1.15);
      var wa = $('#calc-whats');
      if (wa) {
        var msg = 'Olá! Fiz a conta no site da Coral: ' + v.quartos + ' quartos, diária média de ' + brl.format(v.diaria) +
          ', ocupação de ' + v.ocupacao + '% e ' + v.ota + '% das vendas por plataformas. Quero entender isso no diagnóstico.';
        wa.href = linkWhats(msg, 'calculadora');
      }
    }
    Object.keys(campos).forEach(function (k) {
      campos[k].el.addEventListener('input', function () {
        calcula();
        if (!avisou) { avisou = true; track('calc_interaction', { campo: k }); }
      });
    });
    calcula();
  }

  /* ---------- Formulário de diagnóstico ---------- */
  function montaFormularios() {
    $$('form[data-lead]').forEach(function (form) {
      var iniciou = false, aviso = $('.form-aviso', form), botao = $('button[type="submit"]', form);
      form.addEventListener('focusin', function () {
        if (!iniciou) { iniciou = true; track('form_start', { formulario: form.getAttribute('data-lead') }); }
      });
      var tel = $('input[type="tel"]', form);
      if (tel) tel.addEventListener('input', function () {
        var d = tel.value.replace(/\D/g, '').slice(0, 11), f = d;
        if (d.length > 2) f = '(' + d.slice(0, 2) + ') ' + d.slice(2);
        if (d.length > 7) f = '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4);
        tel.value = f;
      });
      function mensagemDe(campo) {
        if (campo.validity.valueMissing) return campo.getAttribute('data-msg-falta') || 'Preencha este campo.';
        if (campo.type === 'tel' && !/^[1-9][1-9](9\d{8}|[2-8]\d{7})$/.test(campo.value.replace(/\D/g, ''))) return 'Informe o WhatsApp com DDD, por exemplo (81) 99999-9999.';
        if (campo.type === 'email' && campo.validity.typeMismatch) return 'Confira o e-mail: falta algo como @ ou .com.';
        return '';
      }
      function valida(campo) {
        var msg = mensagemDe(campo), id = campo.id + '-erro', el = document.getElementById(id);
        if (msg) {
          campo.setAttribute('aria-invalid', 'true');
          if (!el) { el = document.createElement('p'); el.className = 'erro-msg'; el.id = id; campo.parentNode.appendChild(el); }
          el.textContent = msg;
          var desc = (campo.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
          if (desc.indexOf(id) === -1) { desc.push(id); campo.setAttribute('aria-describedby', desc.join(' ')); }
        } else {
          campo.removeAttribute('aria-invalid');
          if (el) el.textContent = '';
        }
        return !msg;
      }
      $$('input[required], select[required], input[type="email"], input[type="tel"]', form).forEach(function (c) {
        if (c.type === 'checkbox' || c.type === 'radio') return;
        c.addEventListener('blur', function () { if (c.value) valida(c); });
        c.addEventListener('input', function () { if (c.getAttribute('aria-invalid')) valida(c); });
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        aviso.hidden = true; aviso.className = 'form-aviso'; aviso.innerHTML = '';
        var ok = true, primeiro = null;
        $$('input[required]:not([type="checkbox"]):not([type="radio"]), select[required], input[type="tel"], input[type="email"]', form).forEach(function (c) {
          if (!c.required && !c.value) return;
          if (!valida(c)) { ok = false; primeiro = primeiro || c; }
        });
        var consent = $('input[name="consentimento"]', form);
        if (consent && !consent.checked) {
          ok = false; primeiro = primeiro || consent;
          mostraAviso('erro', 'Para enviarmos o diagnóstico, marque a autorização de contato.');
        }
        if (!ok) { if (primeiro) primeiro.focus(); return; }

        var dados = {};
        new FormData(form).forEach(function (v, k) { dados[k] = v; });
        dados.formulario = form.getAttribute('data-lead');
        dados.pagina = location.pathname;
        dados.origem = origem();
        dados.consentimento_em = new Date().toISOString();
        // Liga o pedido à visita só quando a medição foi aceita (a chave só existe nesse caso).
        try { var vk = localStorage.getItem('coral_visitor_key'); if (vk) dados.visitor_key = vk; } catch (e2) {}

        if (!CORAL.leadEndpoint) {
          mostraAviso('info', 'Este protótipo ainda não está ligado ao painel da Coral, então os dados não foram enviados. ' +
            'Para não perder seu pedido, fale com a gente pelo WhatsApp.', true);
          return;
        }
        if (botao.disabled) return;
        botao.classList.add('carregando'); botao.disabled = true;
        var controle = typeof AbortController === 'function' ? new AbortController() : null;
        var limite = controle ? setTimeout(function () { controle.abort(); }, 15000) : null;
        fetch(CORAL.leadEndpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
          signal: controle ? controle.signal : undefined
        })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json().catch(function () { return {}; }); })
          .then(function (r) {
            clearTimeout(limite);
            guardaPedido(r && r.id);
            track('form_submit', { formulario: dados.formulario });
            location.href = '/obrigado/';
          })
          .catch(function () {
            clearTimeout(limite);
            botao.classList.remove('carregando'); botao.disabled = false;
            track('form_error', { formulario: dados.formulario });
            mostraAviso('erro', 'Não conseguimos enviar agora. Seus dados continuam aqui; tente de novo ou fale pelo WhatsApp.', true);
          });
      });
      function mostraAviso(tipo, texto, comWhats) {
        aviso.className = 'form-aviso ' + tipo;
        aviso.innerHTML = '';
        var p = document.createElement('p'); p.textContent = texto; aviso.appendChild(p);
        if (comWhats) {
          var a = document.createElement('a');
          a.className = 'btn btn-primario'; a.target = '_blank'; a.rel = 'noopener';
          a.href = linkWhats('Olá! Quero pedir o diagnóstico sem custo da minha hospedagem.', 'form-alternativa');
          a.textContent = 'Pedir pelo WhatsApp';
          a.addEventListener('click', function () { track('whatsapp_click', { local: 'form-alternativa' }); });
          aviso.appendChild(a);
        }
        aviso.hidden = false;
        aviso.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
      }
    });
  }

  /* ---------- Página de obrigado: escolher o horário da reunião ---------- */
  // O id fica só na sessão, fora do endereço. Só vai à Meta, como identificador, se a pessoa aceitou tudo. Sem ele, a página continua com o WhatsApp.
  function guardaPedido(id) {
    try {
      // coral_lead é o aviso à Meta que ainda não saiu (avisaMeta).
      ['coral_pedido', 'coral_lead'].forEach(function (k) { if (id) sessionStorage.setItem(k, id); else sessionStorage.removeItem(k); });
    } catch (e) { /* sem sessionStorage: a página de obrigado fica só com o WhatsApp */ }
  }
  function montaEscolha() {
    var com = $('[data-com-escolha]'), id = '';
    if (!com) return;
    try { id = sessionStorage.getItem('coral_pedido') || ''; } catch (e) {}
    if (!/^[0-9a-f-]{36}$/.test(id)) return;
    var a = $('[data-escolher]', com);
    a.href = CORAL.escolher + id;
    a.addEventListener('click', function () { track('escolher_horario_click'); });
    com.hidden = false;
    $('[data-sem-escolha]').hidden = true;
  }

  /* ---------- Diálogo (lightbox): foco preso, ESC fecha, foco volta ---------- */
  function montaDialogos() {
    $$('[data-abre-dialogo]').forEach(function (b) {
      var d = document.getElementById(b.getAttribute('data-abre-dialogo'));
      if (!d || typeof d.showModal !== 'function') return;
      b.addEventListener('click', function () { d.showModal(); var f = $('.fechar', d); if (f) f.focus(); });
      d.addEventListener('close', function () { b.focus(); });
      d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
      $$('[data-fecha-dialogo]', d).forEach(function (f) { f.addEventListener('click', function () { d.close(); }); });
    });
  }

  /* ---------- Início ---------- */
  montaAvisoCookies();
  montaWhats();
  montaCabecalho();
  montaRevelacao();
  $$('[data-carrossel]').forEach(function (c) { new Carrossel(c); });
  $$('[role="tablist"][data-abas]').forEach(montaAbas);
  montaMarcas();
  montaCalculadora();
  montaFormularios();
  montaEscolha();
  montaDialogos();
  $$('[data-ano]').forEach(function (e) { e.textContent = new Date().getFullYear(); });
})();
