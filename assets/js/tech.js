/* ==========================================================================
   Coral Tech — simulação da Carol (4 cenários + painel da recepção) e
   prévia de campanhas. Regras de comportamento refletem o produto real:
   - a Carol não segura cotação: conduz ao link de reserva na mesma conversa;
   - quem confirma reserva é o sistema da hospedagem, não a Carol;
   - exceção: "Só um instante que vou verificar." (sem prazo e sem citar equipe ao hóspede);
   - o hóspede conversa com a hospedagem; "Carol" é o nome do produto para o dono.
   ========================================================================== */
(function () {
  'use strict';
  var reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var track = (window.CORAL && window.CORAL.track) || function () {};
  function $(id) { return document.getElementById(id); }

  var FOTO = '/assets/img/suite-pousada-vista-jardim-480.jpg';
  var FUNIL_VENDA = ['Perguntou', 'Cotação', 'Link enviado', 'Reservou'];

  var cenarios = [
    {
      hospede: 'Bruno e Camila · 2 adultos', periodo: '12 a 14 de dezembro', historico: '1º contato · viu no Booking', campanhas: 'Pedido no check-in',
      regra: 'Preço e vaga vêm do sistema. Pedido fora do padrão vai para o responsável antes de qualquer resposta.',
      dia: 'HOJE',
      msgs: [
        { t: 'in', h: '23:04', txt: 'Boa noite! Vi a suíte de vocês no Booking por R$ 890 a diária. Fechando direto sai melhor? É de 12 a 14 de dezembro, para 2 adultos.', etapa: 0 },
        { t: 'out', h: '23:04', txt: 'Boa noite! Para 12 a 14 de dezembro a <strong>Suíte Vista Mar</strong> está disponível. Direto com a gente fica <strong>R$ 790 a diária</strong>, com café da manhã e cancelamento grátis até 7 dias antes.', etapa: 1, valor: 'R$ 1.580', feito: 'Consultou vaga e preço no sistema' },
        { t: 'out', h: '23:04', txt: 'São R$ 200 a menos no total, mesma suíte e mesma vista.', foto: 'Suíte Vista Mar · varanda privativa', feito: 'Enviou a foto e a condição direta' },
        { t: 'in', h: '23:06', txt: 'Perfeito. Como faço para garantir?' },
        { t: 'out', h: '23:06', txt: 'Aqui está o link da reserva, já com as datas e a suíte. É só preencher os dados e escolher Pix ou cartão.', link: ['Reserva · Suíte Vista Mar', '12 a 14 dez · R$ 1.580 · Pix ou cartão em até 3x'], etapa: 2, feito: 'Enviou o link de reserva' },
        { t: 'in', h: '23:09', txt: 'Pronto, reservei! 🙌' },
        { t: 'sistema', txt: 'Sistema da hospedagem: reserva confirmada · 12 a 14 dez · R$ 1.580', etapa: 3, status: ['Reserva confirmada', 'ok'], feito: 'Registrou no CRM a reserva confirmada pelo sistema' },
        { t: 'out', h: '23:09', txt: 'Que ótimo, Bruno! A confirmação chega no seu e-mail. Qualquer dúvida até dezembro, é só chamar aqui 😊' }
      ]
    },
    {
      hospede: 'Mateo González · Argentina', periodo: '10 a 14 de fevereiro', historico: '1º contato · espanhol', campanhas: 'Pedido no check-in',
      regra: 'A Carol responde no idioma do hóspede e deixa o resumo em português no painel, para a recepção acompanhar sem traduzir.',
      dia: 'HOJE',
      msgs: [
        { t: 'in', h: '21:48', txt: '¡Hola! ¿Tienen habitación para 2 personas del 10 al 14 de febrero? ¿Cómo es la posada?', etapa: 0 },
        { t: 'out', h: '21:49', txt: '¡Hola, Mateo! Sí, la <strong>Suite Vista Mar</strong> está disponible esas 4 noches, con desayuno frente al mar 🌊', etapa: 1, valor: 'R$ 2.980', foto: 'Suite Vista Mar · balcón frente al mar', feito: 'Consultou vaga e preço no sistema' },
        { t: 'out', h: '21:49', txt: 'El total para dos es <strong>R$ 2.980</strong>, con cancelación gratuita hasta 7 días antes. Aceptamos Pix y tarjeta internacional.' },
        { t: 'in', h: '21:51', txt: 'Perfecto. ¿Puedo pagar en cuotas?' },
        { t: 'out', h: '21:51', txt: '¡Sí! Con tarjeta, hasta 3 cuotas sin interés. Te dejo el enlace con las fechas ya cargadas.', link: ['Reserva · Suite Vista Mar', '10 al 14 feb · R$ 2.980 · hasta 3 cuotas'], etapa: 2, feito: 'Enviou o link de reserva' },
        { t: 'nota', txt: 'Resumo no painel, em português: casal argentino, 10 a 14/02, quer parcelar em 3x no cartão. Link enviado.', status: ['Aguardando a reserva', 'espera'], pendente: 'Aguardando a confirmação do sistema' }
      ]
    },
    {
      hospede: 'Rafael Costa · 2 adultos e bebê', periodo: '22 a 24 de novembro', historico: 'Já se hospedou 2 vezes', campanhas: 'Autorizou',
      regra: 'Berço e saída mais tarde dependem da equipe. A Carol consulta o responsável e só responde com o que foi autorizado.',
      dia: 'HOJE',
      msgs: [
        { t: 'in', h: '14:12', txt: 'Oi! Vamos com um bebê de 1 ano. Vocês têm berço? E dá para sair às 15h no domingo?', etapa: 0 },
        { t: 'out', h: '14:12', txt: 'Oi, Rafael! Que bom ter vocês de volta. Só um instante que vou verificar.', etapa: 1, valor: 'R$ 980', status: ['Consultando o responsável', 'espera'] },
        { t: 'nota', txt: 'Nota interna, o hóspede não vê: a Carol consultou o responsável pelo WhatsApp. Resposta: “Tem berço livre e pode sair às 15h.”', feito: 'Consultou o responsável e recebeu a autorização' },
        { t: 'out', h: '14:19', txt: 'Tudo certo: separamos um berço sem custo, e no domingo vocês podem sair às 15h. Quer que eu envie o link da reserva com essas condições?' },
        { t: 'in', h: '14:20', txt: 'Pode mandar!' },
        { t: 'out', h: '14:20', txt: 'Prontinho, já com o berço e a saída às 15h anotados.', link: ['Reserva · Suíte Jardim', '22 a 24 nov · R$ 980 · berço e saída às 15h'], etapa: 2, status: ['Link enviado', 'ok'], feito: 'Enviou o link com as condições autorizadas' }
      ]
    },
    {
      funil: ['Check-out', 'Nota', 'Avaliação', 'Na base'],
      hospede: 'Juliana Prado · saiu ontem', periodo: 'Suíte 04 · 3 diárias', historico: 'Nota 10 · elogiou o café', campanhas: 'Autorizou no check-in',
      regra: 'Nota de 0 a 6 não vira pedido de avaliação pública: abre um alerta para a gerência resolver antes.',
      dia: 'HOJE',
      msgs: [
        { t: 'out', h: '10:02', txt: 'Oi, Juliana! Obrigado pela estadia com a gente 💙 De 0 a 10, quanto você recomendaria a pousada para um amigo?', etapa: 0, valor: '—' },
        { t: 'in', h: '10:14', txt: '10! Adoramos o café na varanda e o silêncio do quarto.', etapa: 1, valor: 'Nota 10', feito: 'Registrou a nota no CRM' },
        { t: 'out', h: '10:15', txt: 'Que alegria ler isso! Vamos contar para a equipe do café 😊 Se puder deixar esse comentário no Google, ajuda outros viajantes a encontrar a gente.', link: ['Avaliar no Google', 'Leva menos de um minuto'], etapa: 2, feito: 'Enviou o convite para avaliar no Google' },
        { t: 'in', h: '10:21', txt: 'Feito! Queremos voltar no feriado de abril.' },
        { t: 'out', h: '10:21', txt: 'Vamos adorar receber vocês de novo! Quando abrirmos as datas de abril, você fica sabendo antes por aqui.', etapa: 3, status: ['Cliente na base', 'ok'], feito: 'Marcou interesse em abril para campanha' }
      ]
    }
  ];

  var campanhas = [
    {
      rotulo: 'Modelo · Aniversariantes do mês', titulo: 'A lista sai do CRM. O texto passa por você.',
      sub: 'A Carol monta o filtro, você revisa e aprova a mensagem antes do envio.',
      publico: '38 pessoas', recebem: '38 que autorizaram', envio: 'Após sua aprovação',
      msgs: [
        { t: 'out', h: '09:30', txt: 'Oi, Ana! Aqui é da pousada 💙 Dezembro é o mês do seu aniversário, e se quiser comemorar com a gente, reservando direto por aqui você tem 10% de desconto em qualquer data do mês.' },
        { t: 'sistema', txt: 'Para não receber mais mensagens, responda SAIR.' }
      ]
    },
    {
      rotulo: 'Modelo · Quem veio nesta época', titulo: 'Quem já conhece a casa volta pelo canal direto.',
      sub: 'Ex-hóspedes do mesmo período do ano passado recebem um convite com condição própria.',
      publico: '52 hospedados', recebem: '41 que autorizaram', envio: 'Após sua aprovação',
      msgs: [
        { t: 'out', h: '10:00', txt: 'Oi, Ricardo! No ano passado vocês passaram o Carnaval com a gente. Este ano, quem já se hospedou reserva direto com café incluso e saída às 14h. Quer que eu veja as datas?' },
        { t: 'sistema', txt: 'Para não receber mais mensagens, responda SAIR.' }
      ]
    },
    {
      rotulo: 'Modelo · Orçamento que esfriou', titulo: 'Quem pediu preço e sumiu recebe um contato no momento certo.',
      sub: 'Quando abre vaga ou surge condição nas datas pedidas, a Carol retoma a conversa uma vez, sem insistir.',
      publico: '9 conversas', recebem: '9 que autorizaram', envio: 'Quando abrir vaga',
      msgs: [
        { t: 'out', h: '16:40', txt: 'Oi, Júlio! Você tinha perguntado sobre 14 a 16 de novembro. Abriu uma suíte com varanda nessas datas, por R$ 460 a diária. Quer o link da reserva?' },
        { t: 'sistema', txt: 'Para não receber mais mensagens, responda SAIR.' }
      ]
    }
  ];

  /* ---------- Bolhas ---------- */
  function bolha(m) {
    var d = document.createElement('div');
    if (m.t === 'nota') { d.className = 'bolha nota-interna entra'; d.textContent = m.txt; return d; }
    if (m.t === 'sistema') { d.className = 'bolha sistema entra'; d.textContent = m.txt; return d; }
    d.className = 'bolha entra' + (m.t === 'out' ? ' sai' : '');
    var html = '';
    if (m.foto) html += '<div class="foto"><img src="' + FOTO + '" alt="' + m.foto + '" width="480" height="322" loading="lazy" /><span>' + m.foto + '</span></div>';
    html += m.txt;
    if (m.link) html += '<span class="cartao-link"><span><b>' + m.link[0] + '</b><span>' + m.link[1] + '</span></span><em>Abrir</em></span>';
    html += '<span class="hora">' + m.h + '</span>';
    d.innerHTML = html;
    return d;
  }

  /* ---------- Conversa + painel ---------- */
  var caixa = $('whats-msgs');
  if (caixa) {
    var atual = 0, timers = [], jaTocou = false;
    var funil = $('crm-funil'), feitos = $('crm-feitos'), status = $('crm-status');

    function limpa() { timers.forEach(clearTimeout); timers = []; }
    function setStatus(txt, tipo) { status.textContent = txt; status.className = 'etiqueta' + (tipo ? ' ' + tipo : ''); }
    function etapa(i) {
      Array.prototype.forEach.call(funil.children, function (li, k) {
        li.className = k < i ? 'feito' : (k === i ? 'agora' : '');
        if (k === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      });
    }
    function feito(txt, pendente) {
      var li = document.createElement('li'); li.textContent = txt; if (pendente) li.className = 'pendente'; feitos.appendChild(li);
    }
    function aplica(m) {
      if (typeof m.etapa === 'number') etapa(m.etapa);
      if (m.valor) $('crm-valor').textContent = m.valor;
      if (m.status) setStatus(m.status[0], m.status[1]);
      if (m.feito) feito(m.feito);
      if (m.pendente) feito(m.pendente, true);
    }
    function rolaFim() { caixa.scrollTop = caixa.scrollHeight; }

    function toca(i) {
      limpa();
      atual = i;
      var c = cenarios[i];
      caixa.innerHTML = '<span class="whats-dia">' + c.dia + '</span>';
      funil.innerHTML = (c.funil || FUNIL_VENDA).map(function (n) { return '<li>' + n + '</li>'; }).join('');
      feitos.innerHTML = '';
      $('crm-valor').textContent = '—';
      $('crm-hospede').textContent = c.hospede;
      $('crm-periodo').textContent = c.periodo;
      $('crm-historico').textContent = c.historico;
      $('crm-campanhas').textContent = c.campanhas;
      $('crm-regra').textContent = c.regra;
      setStatus('Carol atendendo');
      var assumir = $('assumir'); assumir.setAttribute('aria-pressed', 'false'); assumir.textContent = 'Assumir a conversa na recepção';
      $('whats-status').textContent = 'online';

      if (reduz) {
        c.msgs.forEach(function (m) { caixa.appendChild(bolha(m)); aplica(m); });
        rolaFim();
        return;
      }
      var t = 400;
      c.msgs.forEach(function (m) {
        var espera = m.t === 'in' ? 1300 : (m.t === 'out' ? 900 : 800);
        if (m.t === 'out') {
          timers.push(setTimeout(function () {
            var dig = document.createElement('div'); dig.className = 'digitando'; dig.setAttribute('aria-hidden', 'true');
            dig.innerHTML = '<i></i><i></i><i></i>'; dig.id = 'digitando';
            caixa.appendChild(dig); $('whats-status').textContent = 'digitando…'; rolaFim();
          }, t));
          t += 1100;
        }
        t += espera;
        timers.push(setTimeout(function () {
          var dig = $('digitando'); if (dig) dig.remove();
          $('whats-status').textContent = 'online';
          caixa.appendChild(bolha(m)); aplica(m); rolaFim();
        }, t));
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-cenario]'), function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('[data-cenario]'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        var i = Number(b.getAttribute('data-cenario'));
        jaTocou = true; // escolha do visitante vence o início automático
        toca(i);
        track('carol_scenario_change', { cenario: b.textContent.trim() });
      });
    });
    $('repetir').addEventListener('click', function () { toca(atual); track('tech_demo_play', { cenario: atual, origem: 'repetir' }); });
    $('assumir').addEventListener('click', function () {
      var b = this, on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? 'Devolver a conversa para a Carol' : 'Assumir a conversa na recepção';
      limpa();
      var d = $('digitando'); if (d) d.remove();
      caixa.appendChild(bolha({ t: 'sistema', txt: on ? 'A recepção assumiu a conversa. A Carol parou de responder aqui.' : 'Conversa devolvida para a Carol.' }));
      setStatus(on ? 'Recepção atendendo' : 'Carol atendendo', on ? 'espera' : '');
      rolaFim();
    });

    // Começa quando a conversa aparece na tela
    function inicia() { if (jaTocou) return; jaTocou = true; toca(0); track('tech_demo_play', { cenario: 0, origem: 'automatico' }); }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { inicia(); io.disconnect(); } }, { threshold: .3 });
      io.observe(caixa);
    } else inicia();
  }

  /* ---------- Campanhas ---------- */
  var campCaixa = $('camp-whats');
  if (campCaixa) {
    var campAtual = 0, campTimers = [], campVisto = false;
    function mostraCamp(i) {
      campTimers.forEach(clearTimeout); campTimers = [];
      campAtual = i;
      var c = campanhas[i];
      $('camp-rotulo').textContent = c.rotulo;
      $('camp-titulo').textContent = c.titulo;
      $('camp-sub').textContent = c.sub;
      $('camp-publico').textContent = c.publico;
      $('camp-autorizaram').textContent = c.recebem;
      $('camp-envio').textContent = c.envio;
      campCaixa.innerHTML = '';
      // As mensagens só tocam quando o celular da campanha está na tela
      if (!campVisto) return;
      if (reduz) { c.msgs.forEach(function (m) { campCaixa.appendChild(bolha(m)); }); return; }
      var t = 300;
      c.msgs.forEach(function (m) {
        if (m.t === 'out') {
          campTimers.push(setTimeout(function () {
            var dig = document.createElement('div'); dig.className = 'digitando'; dig.setAttribute('aria-hidden', 'true');
            dig.innerHTML = '<i></i><i></i><i></i>'; campCaixa.appendChild(dig);
          }, t));
          t += 1100;
        }
        t += m.t === 'out' ? 300 : 600;
        campTimers.push(setTimeout(function () {
          var dig = campCaixa.querySelector('.digitando'); if (dig) dig.remove();
          campCaixa.appendChild(bolha(m));
        }, t));
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-camp]'), function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('[data-camp]'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        mostraCamp(Number(b.getAttribute('data-camp')));
        track('campanha_modelo', { modelo: b.querySelector('strong').textContent });
      });
    });
    $('camp-repetir').addEventListener('click', function () { campVisto = true; mostraCamp(campAtual); });
    // Textos já preenchidos; a conversa começa quando o celular aparece na tela
    mostraCamp(0);
    function campInicia() { if (campVisto) return; campVisto = true; mostraCamp(campAtual); }
    if ('IntersectionObserver' in window) {
      var campIo = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { campInicia(); campIo.disconnect(); } }, { threshold: .3 });
      campIo.observe(campCaixa);
    } else campInicia();
  }
})();
