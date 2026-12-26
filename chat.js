(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);

  // ---------- Configuração ----------
  // Quem está usando esta tela. Na tela da empresa (futura), troque para 'empresa'.
  const MEU_PAPEL = 'motorista';
  // Respostas automáticas só para demonstrar. No sistema real, as mensagens da outra pessoa
  // chegam do servidor (WebSocket) e esta opção deve ser false.
  const SIMULAR_RESPOSTAS = true;
  // Dados do motorista: preencha com o que vier do servidor (foto enviada no cadastro).
  const motorista = { nome: 'Motorista', foto: null };

  const ATALHOS = ['Estou a caminho', 'Cheguei na coleta', 'Carga carregada', 'Preciso de ajuda'];

  // O chat só existe quando há uma carga escolhida
  let viagem = null;
  try { viagem = JSON.parse(sessionStorage.getItem('viagem')); } catch (_) { /* sem viagem */ }
  if (!viagem || !viagem.carga) {
    $('#sem-carga').hidden = false;
    $('#rodape').hidden = true;
    return;
  }
  const carga = viagem.carga;
  const CHAVE = `chat:${carga.id}`;

  // Botão Voltar: retorna à tela de onde o motorista veio
  if (/gps\.html/.test(document.referrer)) $('#voltar').href = 'gps.html';

  // ---------- Participantes ----------
  const nomes = { empresa: carga.empresa, motorista: motorista.nome };
  const outroPapel = MEU_PAPEL === 'motorista' ? 'empresa' : 'motorista';
  const iniciais = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('') || '?';

  function avatar(papel) {
    const el = document.createElement('span');
    el.className = `avatar-chat ${papel}`;
    el.setAttribute('aria-hidden', 'true');
    if (papel === 'motorista' && motorista.foto) {
      const img = document.createElement('img');
      img.src = motorista.foto;
      img.alt = '';
      el.append(img);
    } else {
      el.textContent = iniciais(nomes[papel]);
    }
    return el;
  }

  // Faixa de cima: com quem e sobre qual carga
  $('#info-avatar').replaceWith(Object.assign(avatar(outroPapel), { id: 'info-avatar' }));
  $('#info-nome').textContent = nomes[outroPapel];
  $('#info-carga').textContent = `${carga.titulo} · ${carga.origem.nome} → ${carga.destino.nome}`;
  $('#chat-info').hidden = false;

  // ---------- Histórico (nesta demonstração fica no navegador) ----------
  let historico = [];
  try { historico = JSON.parse(sessionStorage.getItem(CHAVE)) || []; } catch (_) { /* começa vazio */ }
  const salvar = () => { try { sessionStorage.setItem(CHAVE, JSON.stringify(historico)); } catch (_) { /* ignora */ } };

  // ---------- Desenho das mensagens ----------
  const lista = $('#lista');
  let ultimoDia = '';
  const hora = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  function rotuloDia(d) {
    const dia = (x) => x.toDateString();
    const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
    if (dia(d) === dia(new Date())) return 'Hoje';
    if (dia(d) === dia(ontem)) return 'Ontem';
    return d.toLocaleDateString('pt-BR');
  }

  function desenhar(m, nova) {
    const data = new Date(m.t);
    if (data.toDateString() !== ultimoDia) {
      ultimoDia = data.toDateString();
      const sep = document.createElement('span');
      sep.className = 'dia';
      sep.textContent = rotuloDia(data);
      lista.append(sep);
    }
    const meu = m.de === MEU_PAPEL;
    const linha = document.createElement('div');
    linha.className = `msg ${meu ? 'msg-meu' : 'msg-outro'}${nova ? ' nova' : ''}`;
    const balao = document.createElement('div');
    balao.className = 'balao';
    const p = document.createElement('p');
    p.textContent = m.texto; // textContent: o texto digitado nunca vira HTML
    const t = document.createElement('time');
    t.dateTime = data.toISOString();
    t.textContent = hora(data);
    balao.append(p, t);
    if (meu) linha.append(balao, avatar(m.de)); else linha.append(avatar(m.de), balao);
    lista.append(linha);
    return linha;
  }

  const fim = () => { lista.scrollTop = lista.scrollHeight; };

  function adicionar(de, texto, nova = true) {
    const m = { de, texto, t: new Date().toISOString() };
    historico.push(m);
    salvar();
    const perto = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 140;
    desenhar(m, nova);
    if (perto || de === MEU_PAPEL) fim();
  }

  // ---------- Envio ----------
  const campo = $('#texto'), botao = $('#enviar');
  function ajustar() {
    campo.style.height = 'auto';
    campo.style.height = Math.min(campo.scrollHeight, 144) + 'px';
    botao.disabled = !campo.value.trim();
  }
  campo.addEventListener('input', ajustar);
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#form-chat').requestSubmit(); }
  });

  $('#form-chat').addEventListener('submit', (e) => {
    e.preventDefault();
    const texto = campo.value.trim();
    if (!texto) return;
    enviar(texto);
    campo.value = '';
    ajustar();
    campo.focus();
  });

  function enviar(texto) {
    adicionar(MEU_PAPEL, texto);
    // Sistema real: envie a mensagem ao servidor aqui, por exemplo
    // socket.send(JSON.stringify({ carga: carga.id, texto }))
    if (SIMULAR_RESPOSTAS) responderDemo(texto);
  }

  // ---------- Respostas de demonstração ----------
  let digitando = null;
  function responderDemo(texto) {
    const t = texto.toLowerCase();
    const resposta = outroPapel === 'empresa'
      ? (/cheguei/.test(t) ? 'Perfeito! O responsável já foi avisado. Pode seguir para o portão de carregamento.'
        : /ajuda|problema/.test(t) ? 'Estamos aqui. Descreva o que aconteceu que já acionamos nossa equipe.'
          : /carregad/.test(t) ? 'Ótimo! Boa viagem e nos avise ao chegar no destino.'
            : /caminho/.test(t) ? 'Combinado! A equipe da coleta está esperando você.'
              : 'Recebido! Qualquer novidade sobre a carga, avise por aqui.')
      : 'Entendido, obrigado!';
    clearTimeout(responderDemo.t);
    if (!digitando) {
      digitando = document.createElement('div');
      digitando.className = 'msg msg-outro nova';
      const b = document.createElement('div');
      b.className = 'balao digitando';
      b.setAttribute('aria-label', 'Digitando…');
      b.innerHTML = '<i></i><i></i><i></i>';
      digitando.append(avatar(outroPapel), b);
      setTimeout(() => { if (digitando) { lista.append(digitando); fim(); } }, 400);
    }
    responderDemo.t = setTimeout(() => {
      digitando?.remove();
      digitando = null;
      adicionar(outroPapel, resposta);
    }, 1600);
  }

  // ---------- Respostas rápidas (só para o motorista) ----------
  if (MEU_PAPEL === 'motorista') {
    ATALHOS.forEach((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.addEventListener('click', () => enviar(t));
      $('#atalhos').append(b);
    });
  }

  // ---------- Início ----------
  if (!historico.length) {
    const saudacao = outroPapel === 'empresa'
      ? `Olá! Aqui é a ${carga.empresa}. Vimos que você aceitou a carga ${carga.titulo}. Qualquer dúvida sobre a coleta em ${carga.origem.nome}, fale por aqui.`
      : `Olá! Sou o motorista da carga ${carga.titulo}. Fale por aqui se precisar de algo.`;
    adicionar(outroPapel, saudacao, false);
  } else {
    historico.forEach((m) => desenhar(m, false));
    fim();
  }
  ajustar();
})();