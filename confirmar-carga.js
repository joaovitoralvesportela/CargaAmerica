(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);

  // ---------- Regras de EXEMPLO ----------
  // Defina aqui as regras reais do seu negócio e confira a legislação aplicável ao transporte de carga.
  const REGRAS = {
    taxaPlataforma: 0.10,                  // 10% do valor do frete
    prazoLiberacao: 'até 2 dias úteis',    // depois que a empresa confirma a entrega
    cancelamento: 'Cancelar antes de iniciar a viagem não tem custo. Depois de iniciada, o cancelamento pode gerar taxa ou penalidade.',
    esperaGratisHoras: 5,                  // espera sem cobrança na coleta e na entrega
  };

  // ---------- Carga escolhida no menu ----------
  let oferta = null;
  try { oferta = JSON.parse(sessionStorage.getItem('oferta')); } catch (_) { /* sem oferta */ }
  if (!oferta || !oferta.carga) {
    $('#sem-oferta').hidden = false;
    $('#barra').hidden = true;
    return;
  }
  const c = oferta.carga;

  // ---------- Cálculos (estimativas) ----------
  const rad = (g) => (g * Math.PI) / 180;
  function km(a, b) { // linha reta x 1,25 para aproximar a distância por estrada
    const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(x)) * 1.25;
  }
  const num = (v) => Math.round(v).toLocaleString('pt-BR');
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dia = (d) => (d.toDateString() === new Date().toDateString() ? 'hoje' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
  const hora = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const distViagem = km(c.origem.pos, c.destino.pos);
  const distColeta = oferta.pos ? km(oferta.pos, c.origem.pos) : null;

  // Janela de coleta de exemplo: de 2 a 5 horas a partir de agora; entrega estimada a 60 km/h
  const ini = new Date(Date.now() + 2 * 3600e3); ini.setMinutes(0, 0, 0);
  const fim = new Date(ini.getTime() + 3 * 3600e3);
  const entrega = new Date(fim.getTime() + (distViagem / 60) * 3600e3);

  const taxa = c.valor * REGRAS.taxaPlataforma;
  const recebe = c.valor - taxa;

  // ---------- Preenche a tela (sempre com textContent) ----------
  const txt = (id, t) => { $('#' + id).textContent = t; };
  txt('c-empresa', c.empresa);
  txt('c-origem', `${c.origem.nome} (${c.origem.pais})`);
  txt('c-destino', `${c.destino.nome} (${c.destino.pais})`);
  txt('c-coleta', `Coleta ${dia(ini)}, entre ${hora(ini)} e ${hora(fim)}`);
  txt('c-entrega', `Entrega prevista ${dia(entrega)}, até ${hora(entrega)}`);
  txt('c-dist', `${num(distViagem)} km`);
  txt('c-ate-coleta', distColeta === null ? '—' : `${num(distColeta)} km`);
  txt('c-peso', `${c.peso} t`);
  txt('c-tipo', c.tipo);
  txt('v-frete', brl(c.valor));
  txt('v-taxa-rotulo', `Taxa da plataforma (${Math.round(REGRAS.taxaPlataforma * 100)}%)`);
  txt('v-taxa', `− ${brl(taxa)}`);
  txt('v-recebe', brl(recebe));
  txt('v-km', `Cerca de ${brl(recebe / distViagem)} por km rodado (estimativa).`);
  txt('r-liberacao', `Depois que a empresa confirmar a entrega, o valor é liberado ${REGRAS.prazoLiberacao}.`);
  txt('r-cancelamento', REGRAS.cancelamento);
  txt('r-espera', `Até ${REGRAS.esperaGratisHoras} horas de espera na coleta e na entrega sem cobrança. Acima disso, a empresa paga um adicional por hora parada.`);

  // ---------- Arraste do caminhão para aceitar ----------
  const trilho = $('#arraste'), truck = $('#truck'), dica = $('#arraste-dica');
  let max = 0, x = 0, arrastando = false, origemX = 0, aceito = false;

  const medir = () => { max = Math.max(1, trilho.clientWidth - truck.offsetWidth - 14); };
  const desenhar = () => trilho.style.setProperty('--x', `${x}px`);

  function aceitar() {
    if (aceito) return;
    aceito = true;
    medir();
    x = max;
    desenhar();
    trilho.dataset.estado = 'ok';
    $('#arraste-texto').textContent = 'Viagem aceita!';
    dica.textContent = '';
    try {
      sessionStorage.setItem('viagem', JSON.stringify({ carga: c, fase: 'coleta', pos: oferta.pos }));
      sessionStorage.removeItem('oferta');
    } catch (_) {
      aceito = false;
      dica.textContent = 'Não foi possível iniciar a viagem neste navegador.';
      return;
    }
    setTimeout(() => { window.location.href = 'gps.html'; }, 1100);
  }

  truck.addEventListener('pointerdown', (e) => {
    if (aceito) return;
    medir();
    arrastando = true;
    origemX = e.clientX - x;
    truck.setPointerCapture(e.pointerId);
    trilho.classList.add('arrastando');
    trilho.classList.remove('dica');
    dica.textContent = '';
  });
  truck.addEventListener('pointermove', (e) => {
    if (!arrastando) return;
    x = Math.max(0, Math.min(max, e.clientX - origemX));
    desenhar();
  });
  function soltar() {
    if (!arrastando) return;
    arrastando = false;
    trilho.classList.remove('arrastando');
    if (x >= max * 0.9) { aceitar(); return; }
    const toque = x < 8; // só tocou, não arrastou
    x = 0;
    desenhar();
    dica.textContent = toque ? 'Arraste o caminhão até a bandeira para aceitar.' : 'Arraste até o fim para aceitar.';
    if (toque) { void trilho.offsetWidth; trilho.classList.add('dica'); }
  }
  truck.addEventListener('pointerup', soltar);
  truck.addEventListener('pointercancel', soltar);

  // Teclado e leitor de tela: Enter ou Espaço aceitam direto (detail 0 = ativado pelo teclado)
  truck.addEventListener('click', (e) => { if (e.detail === 0) aceitar(); });
  window.addEventListener('resize', () => { if (!aceito) { x = 0; desenhar(); } });
})();