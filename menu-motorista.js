(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const LARANJA = '#f47b20', MARINHO = '#0b2a52';

  // Dados do motorista: preencha com o que vier do servidor depois do login.
  // "foto" é o endereço da imagem enviada no cadastro (ex.: '/uploads/motoristas/123.jpg').
  // "foto" é o endereço da imagem enviada no cadastro; sem ela, o círculo mostra as iniciais.
  const motorista = { nome: 'Motorista', foto: null, nota: null, verificado: false, veiculo: null };

  // Cargas de exemplo. No sistema real virão do servidor (cadastradas pelas empresas).
  // "imagens" aceita uma lista de endereços; vazia, mostra imagens de exemplo.
  const carga = (id, tipo, peso, valor, empresa, o, d) => ({
    id, tipo, peso, valor, empresa, imagens: [],
    origem: { nome: o[0], pais: o[1], pos: [o[2], o[3]] },
    destino: { nome: d[0], pais: d[1], pos: [d[2], d[3]] },
  });
  const cargas = [
    carga(1, 'Carga seca', 18, 6800, 'Nordeste Distribuidora', ['Fortaleza', 'Brasil', -3.7319, -38.5267], ['Recife', 'Brasil', -8.0476, -34.877]),
    carga(2, 'Refrigerada', 22, 14500, 'Frio Sul Alimentos', ['São Paulo', 'Brasil', -23.5505, -46.6333], ['Buenos Aires', 'Argentina', -34.6037, -58.3816]),
    carga(3, 'Granel', 27, 9200, 'Grãos do Pampa', ['Porto Alegre', 'Brasil', -30.0346, -51.2177], ['Montevidéu', 'Uruguai', -34.9011, -56.1645]),
    carga(4, 'Carga seca', 20, 11000, 'Andes Comércio', ['Buenos Aires', 'Argentina', -34.6037, -58.3816], ['Santiago', 'Chile', -33.4489, -70.6693]),
    carga(5, 'Prancha (máquinas)', 15, 3900, 'Construtora Planalto', ['Brasília', 'Brasil', -15.7939, -47.8828], ['Goiânia', 'Brasil', -16.6869, -49.2648]),
    carga(6, 'Carga seca', 24, 16800, 'Pacífico Importações', ['Lima', 'Peru', -12.0464, -77.0428], ['Quito', 'Equador', -0.1807, -78.4678]),
    carga(7, 'Granel', 26, 12300, 'Agro Paraguay', ['Assunção', 'Paraguai', -25.2637, -57.5759], ['São Paulo', 'Brasil', -23.5505, -46.6333]),
    carga(8, 'Carga perigosa', 18, 8400, 'Química Bahia', ['Salvador', 'Brasil', -12.9777, -38.5016], ['Belo Horizonte', 'Brasil', -19.9167, -43.9345]),
  ];
  cargas.forEach((c) => { c.titulo = `${c.tipo} · ${c.peso} t`; });

  // ---------- Utilidades ----------
  const esc = (t) => String(t).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const rotuloPino = (v) => 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  const km = (v) => Math.round(v).toLocaleString('pt-BR') + ' km';
  const duracao = (h) => (h >= 24 ? `${Math.floor(h / 24)} d ${Math.round(h % 24)} h` : `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min`);

  function haversine(a, b) {
    const r = (g) => (g * Math.PI) / 180, R = 6371;
    const dLat = r(b[0] - a[0]), dLng = r(b[1] - a[1]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }

  function imagemExemplo(c, n) {
    const fundo = ['#0b2a52', '#1b4278', '#071a33'][n % 3];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="${fundo}"/>
      <g transform="translate(112 52) scale(2.6)"><rect x="1" y="3" width="21" height="15" rx="2" fill="#f47b20"/><path d="M23 8h7l6 6v4H23z" fill="#fff"/><circle cx="9" cy="21" r="4" fill="#fff" stroke="#071a33" stroke-width="2"/><circle cx="29" cy="21" r="4" fill="#fff" stroke="#071a33" stroke-width="2"/></g>
      <text x="160" y="178" text-anchor="middle" fill="#cfdbee" font-family="Arial" font-size="15">${esc(c.tipo)} · foto ${n + 1}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  const fotosDe = (c) => (c.imagens.length ? c.imagens : [0, 1, 2].map((n) => imagemExemplo(c, n)));

  let timerAviso;
  function aviso(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('mostrar');
    clearTimeout(timerAviso);
    timerAviso = setTimeout(() => t.classList.remove('mostrar'), 3200);
  }

  // ---------- Estado ----------
  let ativa = null;        // id da carga escolhida
  let fase = null;         // 'coleta' ou 'entrega'
  let posMotorista = [-15.7939, -47.8828];
  let tokenRota = 0;
  let destacada = null;
  const fotoPos = new Map();
  const pinos = new Map();

  // ---------- Mapa ----------
  const mapa = L.map('mapa', { zoomControl: true }).setView([-15, -58], 4);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(mapa);
  const camadaPinos = L.layerGroup().addTo(mapa);
  const camadaRota = L.layerGroup().addTo(mapa);
  const marcadorEu = L.marker(posMotorista, {
    icon: L.divIcon({ className: '', html: '<span class="eu"></span>', iconSize: [18, 18], iconAnchor: [9, 9] }),
    keyboard: false, zIndexOffset: 500,
  }).addTo(mapa);
  marcadorEu.bindTooltip('Você está aqui');

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition((p) => {
      posMotorista = [p.coords.latitude, p.coords.longitude];
      marcadorEu.setLatLng(posMotorista);
      if (!ativa) mapa.setView(posMotorista, 5);
    }, () => aviso('Não foi possível usar a sua localização. Usando uma posição padrão.'), { timeout: 8000 });
  }

  // ---------- Filtros e lista ----------
  const paises = [...new Set(cargas.flatMap((c) => [c.origem.pais, c.destino.pais]))].sort((a, b) => a.localeCompare(b, 'pt'));
  paises.forEach((p) => $('#f-pais').append(new Option(p, p)));

  // Online: só quem está online vê e aceita cargas (quem já tem uma viagem continua normalmente)
  let online = true;
  try { online = sessionStorage.getItem('online') !== '0'; } catch (_) { /* fica online */ }

  function filtradas() {
    if (!online && ativa === null) return [];
    const pais = $('#f-pais').value, busca = $('#f-busca').value.trim().toLowerCase();
    const [min, max] = $('#f-preco').value ? $('#f-preco').value.split('-').map(Number) : [0, Infinity];
    return cargas.filter((c) => {
      if (c.entregue) return false;
      if (c.id === ativa) return true;
      const texto = `${c.titulo} ${c.empresa} ${c.origem.nome} ${c.destino.nome} ${c.origem.pais} ${c.destino.pais}`.toLowerCase();
      return (!pais || c.origem.pais === pais || c.destino.pais === pais) && c.valor >= min && c.valor <= max && (!busca || texto.includes(busca));
    });
  }

  function cartao(c, i) {
    const el = document.createElement('article');
    el.className = 'carta' + (c.id === ativa ? ' ativa' : '') + (c.id === destacada ? ' destacada' : '');
    el.dataset.id = c.id;
    el.style.setProperty('--i', i);
    const fotos = fotosDe(c);
    const pos = fotoPos.get(c.id) || 0;
    const bloqueada = ativa !== null && c.id !== ativa;
    el.innerHTML = `
      ${c.id === ativa ? '<span class="selo">Carga selecionada</span>' : ''}
      <div class="carrossel">
        <img src="${esc(fotos[pos])}" alt="Foto ${pos + 1} da carga: ${esc(c.titulo)}">
        <button class="seta esq" type="button" aria-label="Foto anterior">&#8249;</button>
        <button class="seta dir" type="button" aria-label="Próxima foto">&#8250;</button>
        <span class="pontos">${pos + 1}/${fotos.length}</span>
      </div>
      <div class="carta-corpo">
        <h3>${esc(c.titulo)}</h3>
        <p class="trajeto">${esc(c.origem.nome)} (${esc(c.origem.pais)}) → ${esc(c.destino.nome)} (${esc(c.destino.pais)})</p>
        <p class="detalhes">${esc(c.empresa)}</p>
        <p class="preco">${brl(c.valor)}</p>
        <button class="btn ${c.id === ativa ? 'btn-cancelar' : 'btn-laranja'} ir" type="button" ${bloqueada ? 'disabled title="Conclua ou cancele a carga atual"' : ''}>${c.id === ativa ? 'Cancelar carga' : 'Ir para a carga'}</button>
      </div>`;
    return el;
  }

  function desenharPinos(lista) {
    camadaPinos.clearLayers();
    pinos.clear();
    if (ativa) return; // com uma carga escolhida, só a rota aparece no mapa
    lista.forEach((c) => {
      const icone = L.divIcon({ className: '', html: `<span class="pino${c.id === destacada ? ' sel' : ''}">${rotuloPino(c.valor)}</span>`, iconSize: [76, 28], iconAnchor: [38, 34] });
      const m = L.marker(c.origem.pos, { icon: icone, title: `${c.titulo}: ${c.origem.nome} → ${c.destino.nome}` }).addTo(camadaPinos);
      m.on('click', () => { destacar(c.id, false); document.querySelector(`.carta[data-id="${c.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      pinos.set(c.id, m);
    });
  }

  function atualizar() {
    const lista = filtradas();
    const box = $('#cartas');
    box.replaceChildren();
    if (!lista.length) box.innerHTML = online ? '<p class="vazio">Nenhuma carga encontrada com esses filtros.</p>' : '<p class="vazio">Você está offline. Fique online pelo menu do seu perfil para ver e aceitar cargas.</p>';
    lista.forEach((c, i) => box.append(cartao(c, i)));
    $('#contador').textContent = !online && ativa === null ? 'Você está offline' : `${lista.length} ${lista.length === 1 ? 'carga disponível' : 'cargas disponíveis'}`;
    desenharPinos(lista);
    const chat = $('#btn-chat');
    chat.disabled = ativa === null;
    chat.title = ativa === null ? 'Escolha uma carga para ativar o chat' : 'Conversar com a empresa sobre esta carga';
    chat.classList.toggle('pronto', ativa !== null);
    $('#btn-gps').classList.toggle('ativo', ativa !== null);
  }

  function destacar(id, mover = true) {
    destacada = id;
    document.querySelectorAll('.carta').forEach((el) => el.classList.toggle('destacada', Number(el.dataset.id) === id));
    document.querySelectorAll('.pino').forEach((el) => el.classList.remove('sel'));
    pinos.get(id)?.getElement()?.querySelector('.pino')?.classList.add('sel');
    const c = cargas.find((x) => x.id === id);
    if (c && mover) mapa.panTo(c.origem.pos);
  }

  ['#f-pais', '#f-preco'].forEach((s) => $(s).addEventListener('change', atualizar));
  $('#f-busca').addEventListener('input', atualizar);

  $('#cartas').addEventListener('click', (e) => {
    const el = e.target.closest('.carta');
    if (!el) return;
    const c = cargas.find((x) => x.id === Number(el.dataset.id));
    if (e.target.closest('.seta')) {
      const fotos = fotosDe(c);
      const passo = e.target.closest('.esq') ? -1 : 1;
      const nova = ((fotoPos.get(c.id) || 0) + passo + fotos.length) % fotos.length;
      fotoPos.set(c.id, nova);
      el.querySelector('img').src = fotos[nova];
      el.querySelector('img').alt = `Foto ${nova + 1} da carga: ${c.titulo}`;
      el.querySelector('.pontos').textContent = `${nova + 1}/${fotos.length}`;
    } else if (e.target.closest('.ir')) {
      if (c.id === ativa) cancelar(); else irParaCarga(c.id);
    } else if (!ativa) {
      destacar(c.id);
    }
  });

  // ---------- Viagem (a navegação acontece na tela do GPS) ----------
  const ETAPAS = { coleta: 'Indo para a coleta', entrega: 'Seguindo para a entrega' };

  function mostrarViagem() {
    const c = cargas.find((x) => x.id === ativa);
    if (!c) { $('#painel-rota').hidden = true; return; }
    $('#painel-rota').hidden = false;
    $('#rota-titulo').textContent = 'Viagem em andamento';
    $('#rota-info').textContent = `${ETAPAS[fase]} · ${c.origem.nome} → ${c.destino.nome}`;
    $('#rota-avancar').textContent = 'Abrir GPS';
    $('#rota-cancelar').hidden = fase !== 'coleta';
    camadaRota.clearLayers();
    const linha = L.polyline([posMotorista, c.origem.pos, c.destino.pos], { color: LARANJA, weight: 4, opacity: 0.8, dashArray: '8 10' }).addTo(camadaRota);
    mapa.fitBounds(linha.getBounds(), { padding: [60, 60] });
  }

  function irParaCarga(id) {
    const c = cargas.find((x) => x.id === id);
    try {
      sessionStorage.setItem('oferta', JSON.stringify({ carga: c, pos: posMotorista }));
    } catch (_) {
      aviso('Não foi possível abrir a confirmação neste navegador.');
      return;
    }
    window.location.href = 'confirmar-carga.html';
  }

  function cancelar() {
    try { sessionStorage.removeItem('viagem'); } catch (_) { /* ignora */ }
    ativa = null; fase = null;
    camadaRota.clearLayers();
    $('#painel-rota').hidden = true;
    atualizar();
  }

  $('#rota-cancelar').addEventListener('click', cancelar);
  $('#rota-avancar').addEventListener('click', () => { window.location.href = 'gps.html'; });

  // ---------- Chat, GPS e botões das telas futuras ----------
  $('#btn-chat').addEventListener('click', () => {
    if (ativa) window.location.href = 'chat.html';
  });
  $('#btn-gps').addEventListener('click', () => {
    if (ativa) { window.location.href = 'gps.html'; return; }
    trocarVista('mapa');
    mapa.setView(posMotorista, 6);
    aviso('Escolha uma carga para abrir o GPS.');
  });
  document.querySelectorAll('[data-futuro]').forEach((b) =>
    b.addEventListener('click', () => aviso(`${b.dataset.futuro}: tela em desenvolvimento.`)));

  // ---------- Celular: alternar lista e mapa ----------
  function trocarVista(v) {
    $('#painel').dataset.vista = v;
    document.querySelectorAll('.vista-abas button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.vista === v)));
    setTimeout(() => mapa.invalidateSize(), 50);
  }
  document.querySelectorAll('.vista-abas button').forEach((b) => b.addEventListener('click', () => trocarVista(b.dataset.vista)));
  window.addEventListener('resize', () => mapa.invalidateSize());

  // ---------- Perfil do motorista ----------
  const iniciais = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('') || '?';
  function desenharFoto(el) {
    el.replaceChildren();
    if (motorista.foto) {
      const img = document.createElement('img');
      img.src = motorista.foto;
      img.alt = '';
      el.append(img);
    } else {
      el.textContent = iniciais(motorista.nome);
    }
  }
  function desenharPerfil() {
    desenharFoto($('#avatar-conteudo'));
    desenharFoto($('#mp-avatar'));
    $('#mp-nome').textContent = motorista.nome;
    $('#mp-nota').textContent = motorista.nota != null ? `\u2605 ${motorista.nota.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}` : 'Ainda sem avaliações';
    $('#mp-selo').hidden = !motorista.verificado;
    $('#mp-veiculo').textContent = motorista.veiculo ? `${motorista.veiculo.placa} · ${motorista.veiculo.tipo}` : 'Nenhum veículo selecionado';
  }

  // Menu que abre na bolinha
  const botaoPerfil = $('#avatar'), menuPerfil = $('#menu-perfil');
  function abrirMenu(abrir) {
    menuPerfil.hidden = !abrir;
    botaoPerfil.setAttribute('aria-expanded', String(abrir));
    if (abrir) $('#mp-online').focus();
  }
  botaoPerfil.addEventListener('click', () => abrirMenu(menuPerfil.hidden));
  document.addEventListener('click', (e) => { if (!menuPerfil.hidden && !e.target.closest('.perfil')) abrirMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menuPerfil.hidden) { abrirMenu(false); botaoPerfil.focus(); }
  });
  menuPerfil.addEventListener('click', (e) => { if (e.target.closest('[data-futuro], a')) abrirMenu(false); });

  // Online / offline
  function aplicarOnline() {
    $('#mp-online').setAttribute('aria-checked', String(online));
    $('#mp-online-txt').textContent = online ? 'Online' : 'Offline';
    $('#status-ponto').dataset.online = String(online);
    botaoPerfil.setAttribute('aria-label', `Menu do motorista (${online ? 'online' : 'offline'})`);
  }
  $('#mp-online').addEventListener('click', () => {
    online = !online;
    try { sessionStorage.setItem('online', online ? '1' : '0'); } catch (_) { /* ignora */ }
    aplicarOnline();
    atualizar();
    aviso(online ? 'Você está online. As cargas voltaram a aparecer.' : 'Você está offline. Fique online para ver e aceitar cargas.');
  });

  // Sair da conta, com confirmação (bloqueado durante uma viagem)
  const dialogoSair = $('#dlg-sair');
  $('#mp-sair').addEventListener('click', () => {
    abrirMenu(false);
    const bloqueado = ativa !== null;
    $('#dlg-sair-titulo').textContent = bloqueado ? 'Viagem em andamento' : 'Sair da conta?';
    $('#dlg-sair-texto').textContent = bloqueado ? 'Termine ou cancele a viagem antes de sair da conta.' : 'Você precisará entrar de novo para ver e aceitar cargas.';
    $('#dlg-sair-ok').hidden = bloqueado;
    $('#dlg-sair-cancelar').textContent = bloqueado ? 'Entendi' : 'Cancelar';
    dialogoSair.showModal();
  });
  dialogoSair.addEventListener('close', () => {
    const sair = dialogoSair.returnValue === 'sair';
    dialogoSair.returnValue = '';
    if (!sair) return;
    // Sistema real: peça ao servidor para encerrar a sessão (por exemplo, fetch('/api/sair', { method: 'POST' }))
    // antes de continuar. Aqui só limpamos os dados guardados neste navegador.
    try { sessionStorage.clear(); } catch (_) { /* ignora */ }
    window.location.href = 'login.html';
  });

  desenharPerfil();
  aplicarOnline();

  try {
    (JSON.parse(sessionStorage.getItem('entregues') || '[]')).forEach((id) => {
      const c = cargas.find((x) => x.id === id);
      if (c) c.entregue = true;
    });
    const v = JSON.parse(sessionStorage.getItem('viagem'));
    if (v && v.carga && cargas.some((c) => c.id === v.carga.id && !c.entregue)) {
      ativa = v.carga.id;
      fase = v.fase;
      if (v.pos) { posMotorista = v.pos; marcadorEu.setLatLng(posMotorista); }
    }
  } catch (_) { /* sem viagem salva */ }

  atualizar();
  if (ativa) mostrarViagem();
})();