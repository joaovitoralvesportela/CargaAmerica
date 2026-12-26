(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);

  // ---------- Configuração ----------
  let simulando = true;            // true = viagem simulada; false = usa o GPS do aparelho
  const MULTS = [20, 60, 200];     // velocidades da simulação (vezes a velocidade real)
  const FATOR_CAMINHAO = 1.25;     // o serviço de rotas calcula tempo de carro; caminhão é mais lento
  const LARANJA = '#f47b20';

  // ---------- Viagem escolhida no menu ----------
  let viagem = null;
  try { viagem = JSON.parse(sessionStorage.getItem('viagem')); } catch (_) { /* sem viagem */ }
  if (!viagem || !viagem.carga) { $('#sem-viagem').hidden = false; return; }
  const carga = viagem.carga;
  let fase = viagem.fase === 'entrega' ? 'entrega' : 'coleta';
  const ll = (p) => [p[1], p[0]]; // o menu guarda [lat, lng]; o MapLibre usa [lng, lat]

  // ---------- Geometria ----------
  const rad = (g) => (g * Math.PI) / 180;
  function dist(a, b) {
    const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(x));
  }
  function rumo(a, b) {
    const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
    const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }
  const suavizar = (a, b, t) => (a + (((b - a + 540) % 360) - 180) * t + 360) % 360;

  const fmtDist = (m) => (m < 1000
    ? `${Math.max(10, Math.round(m / 10) * 10)} m`
    : `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`);
  const fmtTempo = (s) => {
    const min = Math.round(s / 60);
    return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`;
  };

  // ---------- Estado da rota ----------
  let coords = [], cumG = [], total = 1, steps = [], cumS = [], nominalMs = 22, alvoAtual = null;
  let d = 0, idx = 0, rodando = false, recalculando = false, posReal = null, velReal = null;
  let seguir = true, zoomSeguir = 15.5, rumoSuave = 0, ultimaPos = null, voz = false, multI = 1, ultimoPasso = -1;
  const anunciados = new Set();
  const cache = {};
  const txt = (id, t) => { if (cache[id] !== t) { cache[id] = t; $('#' + id).textContent = t; } };

  function pontoEm(m) {
    m = Math.max(0, Math.min(total, m));
    let lo = 0, hi = cumG.length - 1;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (cumG[mid] <= m) lo = mid; else hi = mid; }
    const seg = cumG[hi] - cumG[lo] || 1, t = (m - cumG[lo]) / seg;
    return { pos: [coords[lo][0] + (coords[hi][0] - coords[lo][0]) * t, coords[lo][1] + (coords[hi][1] - coords[lo][1]) * t], i: lo };
  }

  // ---------- Rota (OSRM, serviço de demonstração) ----------
  async function buscarRota(de, para) {
    const url = `https://router.project-osrm.org/route/v1/driving/${de[0]},${de[1]};${para[0]},${para[1]}?overview=full&geometries=geojson&steps=true`;
    try {
      const j = await (await fetch(url)).json();
      if (j.code === 'Ok') {
        const r = j.routes[0];
        return { coords: r.geometry.coordinates, dist: r.distance, dur: r.duration, steps: r.legs.flatMap((l) => l.steps), estimada: false };
      }
    } catch (_) { /* usa a linha reta abaixo */ }
    const dd = dist(de, para) * 1.25;
    return {
      coords: [de, para], dist: dd, dur: dd / 22, estimada: true,
      steps: [{ distance: dd, name: '', maneuver: { type: 'depart' } }, { distance: 0, name: '', maneuver: { type: 'arrive' } }],
    };
  }

  function prepararRota(r) {
    coords = r.coords;
    cumG = [0];
    for (let i = 1; i < coords.length; i++) cumG.push(cumG[i - 1] + dist(coords[i - 1], coords[i]));
    total = cumG[cumG.length - 1] || 1;
    steps = r.steps;
    const k = total / (r.dist || total);
    cumS = [];
    let a = 0;
    steps.forEach((s) => { cumS.push(a); a += s.distance * k; });
    nominalMs = r.dist && r.dur ? r.dist / r.dur / FATOR_CAMINHAO : 22;
    d = 0; idx = 0; ultimoPasso = -1;
    anunciados.clear();
  }

  // ---------- Textos das manobras ----------
  const DIR = { left: 'à esquerda', right: 'à direita', 'slight left': 'levemente à esquerda', 'slight right': 'levemente à direita', 'sharp left': 'acentuadamente à esquerda', 'sharp right': 'acentuadamente à direita' };
  const ANGULO = { straight: 0, 'slight right': 45, right: 90, 'sharp right': 135, uturn: 180, 'sharp left': -135, left: -90, 'slight left': -45 };
  function descrever(s) {
    const m = s.maneuver || {}, mod = m.modifier || 'straight';
    switch (m.type) {
      case 'depart': return 'Siga em frente';
      case 'arrive': return 'Você chegou ao destino';
      case 'roundabout': case 'rotary': return m.exit ? `Na rotatória, pegue a ${m.exit}ª saída` : 'Entre na rotatória';
      case 'merge': return 'Entre na pista';
      case 'on ramp': return 'Pegue a entrada';
      case 'off ramp': return 'Pegue a saída';
      case 'fork': return mod.includes('left') ? 'Mantenha-se à esquerda' : 'Mantenha-se à direita';
      case 'continue': case 'new name': return 'Continue em frente';
      default:
        if (mod === 'uturn') return 'Faça o retorno';
        return mod === 'straight' ? 'Siga em frente' : `Vire ${DIR[mod] || ''}`.trim();
    }
  }
  function falar(t) {
    if (!voz || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'pt-BR';
    speechSynthesis.speak(u);
  }

  // ---------- Mapa ----------
  // Mapa-base: OpenStreetMap (não pede chave). Para uso comercial ou muito acesso, troque URL_TILES
  // pelo endereço de um provedor de mapas contratado (MapTiler, Stadia, Mapbox etc.).
  const URL_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const ESCURO_INVERTIDO = true; // modo noite inverte as cores do mapa; se ficar estranho, use false (só escurece)
  const map = new maplibregl.Map({
    container: 'gps-mapa-el', center: ll(viagem.pos || carga.origem.pos), zoom: 5, maxPitch: 75, attributionControl: { compact: true },
    style: {
      version: 8,
      sources: { osm: { type: 'raster', tiles: [URL_TILES], tileSize: 256, maxzoom: 19, attribution: '&copy; contribuidores do OpenStreetMap' } },
      layers: [{ id: 'base', type: 'raster', source: 'osm' }],
    },
  });

  const elEu = document.createElement('div');
  elEu.className = 'gps-eu';
  elEu.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4 40 40 24 32 8 40Z" fill="#f47b20" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
  const marcadorEu = new maplibregl.Marker({ element: elEu, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(ll(viagem.pos || carga.origem.pos)).addTo(map);
  const elAlvo = document.createElement('div');
  const marcadorAlvo = new maplibregl.Marker({ element: elAlvo }).setLngLat(ll(carga.origem.pos)).addTo(map);

  const geo = (c) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: c } });
  function desenharRota(pos, i) {
    map.getSource('feito').setData(geo(coords.slice(0, i + 1).concat([pos])));
    map.getSource('falta').setData(geo([pos].concat(coords.slice(i + 1))));
  }

  function aplicarTema(t) {
    document.body.dataset.tema = t;
    if (!map.isStyleLoaded()) return;
    const escuro = t === 'escuro';
    const p = !escuro
      ? { 'raster-hue-rotate': 0, 'raster-brightness-min': 0, 'raster-brightness-max': 1, 'raster-saturation': 0 }
      : ESCURO_INVERTIDO
        ? { 'raster-hue-rotate': 180, 'raster-brightness-min': 1, 'raster-brightness-max': 0.06, 'raster-saturation': 0 }
        : { 'raster-hue-rotate': 0, 'raster-brightness-min': 0, 'raster-brightness-max': 0.45, 'raster-saturation': -0.5 };
    Object.entries(p).forEach(([k, v]) => map.setPaintProperty('base', k, v));
    map.setPaintProperty('falta-borda', 'line-color', escuro ? '#071a33' : '#ffffff');
  }

  function aviso(msg, ms = 4000) {
    const el = $('#gps-aviso');
    el.textContent = msg;
    clearTimeout(aviso.t);
    if (msg && ms) aviso.t = setTimeout(() => { el.textContent = ''; }, ms);
  }

  // ---------- Câmera: o mapa gira e fica inclinado, com o caminhão mais embaixo ----------
  function camera(pos, brg) {
    if (!seguir) return;
    map.jumpTo({ center: pos, bearing: brg, pitch: 60, zoom: zoomSeguir, padding: { top: Math.round(map.getContainer().clientHeight * 0.3), bottom: 0, left: 0, right: 0 } });
  }
  function liberar(e) {
    if (!e.originalEvent) return; // só quando é o motorista mexendo no mapa
    seguir = false;
    $('#z-centro').setAttribute('aria-pressed', 'false');
  }
  ['dragstart', 'rotatestart', 'pitchstart', 'zoomstart'].forEach((ev) => map.on(ev, liberar));

  // ---------- Próxima manobra e dados da viagem ----------
  function atualizarManobra() {
    let i = 1;
    while (i < steps.length - 1 && cumS[i] <= d + 5) i++;
    const j = Math.min(i, steps.length - 1);
    const s = steps[j];
    const faltam = Math.max(0, (steps.length > 1 ? cumS[j] : total) - d);
    txt('manobra-dist', fmtDist(faltam));
    if (j !== ultimoPasso) {
      ultimoPasso = j;
      const mod = (s.maneuver && s.maneuver.modifier) || 'straight';
      $('#manobra-seta').style.transform = `rotate(${ANGULO[mod] ?? 0}deg)`;
      txt('manobra-texto', descrever(s));
      txt('manobra-rua', s.name || s.ref || '');
      const card = $('#manobra');
      card.classList.remove('troca');
      void card.offsetWidth; // reinicia a animação
      card.classList.add('troca');
    }
    if (faltam <= 450 && !anunciados.has(j)) {
      anunciados.add(j);
      falar(`Em ${fmtDist(faltam)}, ${descrever(s)}`);
    }
  }

  function atualizarDados() {
    const resta = Math.max(0, total - d);
    const seg = resta / nominalMs;
    txt('d-chegada', new Date(Date.now() + seg * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    txt('d-tempo', fmtTempo(seg));
    txt('d-dist', fmtDist(resta));
    const vel = simulando ? nominalMs * 3.6 : velReal;
    txt('d-vel', vel == null ? '—' : `${Math.round(vel)} km/h`);
  }

  // ---------- Etapas: coleta e entrega ----------
  function salvar() { try { sessionStorage.setItem('viagem', JSON.stringify(viagem)); } catch (_) { /* ignora */ } }

  async function iniciarEtapa() {
    rodando = false;
    $('#chegada').hidden = true;
    aviso('Calculando a rota…', 0);
    const de = simulando ? ll(fase === 'coleta' ? (viagem.pos || carga.origem.pos) : carga.origem.pos) : posReal;
    alvoAtual = ll(fase === 'coleta' ? carga.origem.pos : carga.destino.pos);
    const r = await buscarRota(de, alvoAtual);
    prepararRota(r);
    if (viagem.progresso && viagem.faseProg === fase) d = Math.min(viagem.progresso, Math.max(0, total - 30)); // continua de onde parou
    elAlvo.className = `gps-alvo ${fase}`;
    marcadorAlvo.setLngLat(alvoAtual);
    marcadorEu.setLngLat(de);
    txt('etapa-chip', fase === 'coleta' ? `Etapa 1 de 2 · Coleta em ${carga.origem.nome}` : `Etapa 2 de 2 · Entrega em ${carga.destino.nome}`);
    rumoSuave = coords.length > 1 ? rumo(coords[0], coords[1]) : 0;
    ultimaPos = de;
    seguir = true;
    $('#z-centro').setAttribute('aria-pressed', 'true');
    map.jumpTo({ center: de, zoom: zoomSeguir, pitch: 60, bearing: rumoSuave });
    desenharRota(de, 0);
    rodando = true;
    aviso(r.estimada ? 'O serviço de rotas não respondeu: trajeto estimado em linha reta.' : '');
  }

  function chegar() {
    rodando = false;
    const col = fase === 'coleta';
    $('#chegada-titulo').textContent = col ? 'Você chegou à coleta' : 'Você chegou à entrega';
    $('#chegada-texto').textContent = col
      ? `${carga.origem.nome} · ${carga.empresa}. Confirme quando a carga estiver carregada.`
      : `${carga.destino.nome}. Confirme a entrega para finalizar a viagem.`;
    $('#chegada-ok').textContent = col ? 'Carga carregada · seguir para a entrega' : 'Entrega concluída';
    $('#chegada').hidden = false;
    falar(col ? 'Você chegou à coleta.' : 'Você chegou ao destino.');
  }

  let encerrada = false;
  function finalizar() {
    encerrada = true;
    try {
      const e = JSON.parse(sessionStorage.getItem('entregues') || '[]');
      e.push(carga.id);
      sessionStorage.setItem('entregues', JSON.stringify(e));
      sessionStorage.removeItem('viagem');
    } catch (_) { /* ignora */ }
    window.location.href = 'menu-motorista.html';
  }

  $('#chegada-ok').addEventListener('click', () => {
    if (fase === 'coleta') {
      fase = 'entrega';
      viagem.fase = 'entrega';
      viagem.pos = carga.origem.pos;
      viagem.progresso = 0;
      salvar();
      iniciarEtapa();
    } else {
      finalizar();
    }
  });

  // ---------- GPS real (usado quando simulando = false) ----------
  async function recalcular(pos) {
    if (recalculando) return;
    recalculando = true;
    aviso('Recalculando a rota…', 0);
    prepararRota(await buscarRota(pos, alvoAtual));
    recalculando = false;
    aviso('');
  }
  function vigiar() {
    navigator.geolocation.watchPosition((p) => {
      if (!rodando) return;
      const pos = [p.coords.longitude, p.coords.latitude];
      velReal = p.coords.speed != null ? p.coords.speed * 3.6 : null;
      let melhor = idx, menor = Infinity;
      for (let i = Math.max(0, idx - 5); i < Math.min(coords.length, idx + 500); i++) {
        const x = dist(pos, coords[i]);
        if (x < menor) { menor = x; melhor = i; }
      }
      if (menor > 150) { recalcular(pos); return; } // saiu da rota
      idx = melhor;
      d = cumG[melhor];
    }, () => aviso('Sinal de GPS perdido.'), { enableHighAccuracy: true, maximumAge: 1000 });
  }

  // ---------- Laço de animação ----------
  let tAnt = performance.now(), tFonte = 0;
  function quadro(agora) {
    const dt = Math.min(0.1, (agora - tAnt) / 1000);
    tAnt = agora;
    if (rodando && !recalculando) {
      if (simulando) d = Math.min(total, d + nominalMs * MULTS[multI] * dt);
      const { pos, i } = pontoEm(d);
      idx = i;
      const frente = pontoEm(d + 60).pos;
      if (dist(pos, frente) > 1) rumoSuave = suavizar(rumoSuave, rumo(pos, frente), Math.min(1, dt * 4));
      ultimaPos = pos;
      marcadorEu.setLngLat(pos).setRotation(rumoSuave);
      camera(pos, rumoSuave);
      if (agora - tFonte > 300) { desenharRota(pos, i); tFonte = agora; }
      atualizarManobra();
      atualizarDados();
      if (d >= total - 12) chegar();
    }
    requestAnimationFrame(quadro);
  }

  // ---------- Botões ----------
  $('#z-mais').addEventListener('click', () => (seguir ? (zoomSeguir = Math.min(19, zoomSeguir + 1)) : map.zoomTo(map.getZoom() + 1)));
  $('#z-menos').addEventListener('click', () => (seguir ? (zoomSeguir = Math.max(8, zoomSeguir - 1)) : map.zoomTo(map.getZoom() - 1)));
  $('#z-centro').addEventListener('click', () => {
    seguir = true;
    $('#z-centro').setAttribute('aria-pressed', 'true');
    if (ultimaPos) camera(ultimaPos, rumoSuave);
  });
  $('#b-voz').addEventListener('click', (e) => {
    voz = !voz;
    e.currentTarget.setAttribute('aria-pressed', String(voz));
    if (voz) falar('Voz ativada.'); else if ('speechSynthesis' in window) speechSynthesis.cancel();
  });
  $('#b-tema').addEventListener('click', (e) => {
    const novo = document.body.dataset.tema === 'escuro' ? 'claro' : 'escuro';
    e.currentTarget.setAttribute('aria-pressed', String(novo === 'claro'));
    aplicarTema(novo);
  });
  $('#b-chat').addEventListener('click', () => { window.location.href = 'chat.html'; });
  const botaoDemo = $('#b-demo');
  const rotuloDemo = () => { botaoDemo.textContent = `Demo ×${MULTS[multI]}`; };
  botaoDemo.addEventListener('click', () => { multI = (multI + 1) % MULTS.length; rotuloDemo(); });

  // Ao sair da tela (chat, menu...), guarda o ponto da rota para continuar de onde parou
  window.addEventListener('pagehide', () => {
    if (encerrada) return;
    viagem.progresso = d;
    viagem.faseProg = fase;
    salvar();
  });

  // ---------- Início ----------
  const hora = new Date().getHours();
  document.body.dataset.tema = hora >= 18 || hora < 6 ? 'escuro' : 'claro'; // noturno automático
  $('#b-tema').setAttribute('aria-pressed', String(document.body.dataset.tema === 'claro'));

  if (!simulando && !navigator.geolocation) simulando = true;
  botaoDemo.hidden = !simulando;
  rotuloDemo();

  map.on('load', () => {
    const linha = (id, cor, largura, opac) => map.addLayer({ id, type: 'line', source: id.replace('-borda', ''), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': cor, 'line-width': largura, 'line-opacity': opac } });
    map.addSource('feito', { type: 'geojson', data: geo([]) });
    map.addSource('falta', { type: 'geojson', data: geo([]) });
    linha('feito', '#8392a8', 8, 0.55);
    linha('falta-borda', '#071a33', 14, 0.9);
    linha('falta', LARANJA, 8, 1);
    aplicarTema(document.body.dataset.tema);
    if (simulando) {
      iniciarEtapa();
    } else {
      navigator.geolocation.getCurrentPosition((p) => {
        posReal = [p.coords.longitude, p.coords.latitude];
        iniciarEtapa();
        vigiar();
      }, () => {
        simulando = true;
        botaoDemo.hidden = false;
        aviso('Sem permissão de localização. Usando a simulação.');
        iniciarEtapa();
      }, { enableHighAccuracy: true, timeout: 10000 });
    }
    requestAnimationFrame(quadro);
  });
})();