// cargaAmerica - tela de cadastro de carga (4 etapas)
var form = document.getElementById('form-carga');
var etapas = form.querySelectorAll('.etapa-form');
var marcadores = document.querySelectorAll('.etapas li');
var btnVoltar = document.getElementById('voltar');
var btnAvancar = document.getElementById('avancar');
var aviso = document.getElementById('cad-aviso');
var atual = 1;
var TOTAL = etapas.length;

function valor(id) { return document.getElementById(id).value.trim(); }
function texto(id) { var s = document.getElementById(id); return s.options[s.selectedIndex].text; }
function marcados(nome) {
  return Array.prototype.map.call(form.querySelectorAll('input[name=' + nome + ']:checked'), function (i) {
    return i.parentNode.textContent.trim();
  });
}
function formatarData(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function dataLocal() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Datas: não aceita coleta no passado nem entrega antes da coleta
var hoje = dataLocal();
document.getElementById('dcol').min = hoje;
document.getElementById('dent').min = hoje;
document.getElementById('dcol').addEventListener('change', function () {
  document.getElementById('dent').min = this.value || hoje;
});

// Campos extras que dependem do tipo de carga
function atualizarTipo() {
  var tipo = document.getElementById('tipo').value;
  document.querySelectorAll('.campo-condicional').forEach(function (c) { c.hidden = c.dataset.para !== tipo; });
}
document.getElementById('tipo').addEventListener('change', atualizarTipo);

// Aviso quando a carga cruza fronteira
function atualizarFronteira() {
  document.getElementById('aviso-fronteira').hidden = document.getElementById('po').value === document.getElementById('pd').value;
}
document.getElementById('po').value = 'Brasil';
document.getElementById('po').addEventListener('change', atualizarFronteira);
document.getElementById('pd').addEventListener('change', atualizarFronteira);
atualizarTipo();
atualizarFronteira();

function mostrar(n) {
  atual = n;
  etapas.forEach(function (e) { e.hidden = Number(e.dataset.etapa) !== n; });
  marcadores.forEach(function (m) {
    var i = Number(m.dataset.etapa);
    m.classList.toggle('ativa', i === n);
    m.classList.toggle('feita', i < n);
    if (i === n) { m.setAttribute('aria-current', 'step'); } else { m.removeAttribute('aria-current'); }
  });
  btnVoltar.hidden = n === 1;
  btnAvancar.textContent = n === TOTAL ? 'Publicar carga' : 'Continuar';
  aviso.textContent = '';
  if (n === TOTAL) { montarResumo(); }
}

function montarResumo() {
  var itens = [
    ['Rota', valor('co') + ', ' + texto('po') + ' → ' + valor('cd') + ', ' + texto('pd')],
    ['Coleta', formatarData(valor('dcol'))],
    ['Entrega até', formatarData(valor('dent'))],
    ['Carga', valor('desc') + ' · ' + texto('tipo') + ' · ' + valor('peso') + ' t'],
    ['Caminhão', valor('qveic') + ' × ' + texto('veic')]
  ];
  if (valor('frete')) { itens.push(['Frete oferecido', valor('frete') + ' ' + texto('moedaf')]); }
  var cuidados = marcados('exig');
  if (cuidados.length) { itens.push(['Cuidados', cuidados.join(', ')]); }
  var docs = marcados('docs');
  if (docs.length) { itens.push(['Documentos', docs.join(', ')]); }
  var lista = document.getElementById('resumo-carga');
  lista.textContent = '';
  itens.forEach(function (par) {
    var linha = document.createElement('div');
    var dt = document.createElement('dt');
    var dd = document.createElement('dd');
    dt.textContent = par[0];
    dd.textContent = par[1];
    linha.appendChild(dt);
    linha.appendChild(dd);
    lista.appendChild(linha);
  });
}

// Confere os campos da etapa atual antes de seguir
function etapaValida() {
  var etapa = etapas[atual - 1];
  var campos = etapa.querySelectorAll('input, select, textarea');
  for (var i = 0; i < campos.length; i++) {
    if (!campos[i].checkValidity()) { campos[i].reportValidity(); return false; }
  }
  if (etapa.querySelector('#dcol') && valor('dent') < valor('dcol')) {
    aviso.textContent = 'A data de entrega não pode ser antes da coleta.';
    return false;
  }
  if (etapa.querySelector('#tmin') && document.getElementById('tipo').value === 'refrigerada' &&
    valor('tmin') !== '' && valor('tmax') !== '' && Number(valor('tmin')) > Number(valor('tmax'))) {
    aviso.textContent = 'A temperatura mínima não pode ser maior que a máxima.';
    return false;
  }
  return true;
}

btnAvancar.addEventListener('click', function () {
  if (!etapaValida()) { return; }
  var topo = document.querySelector('.etapas');
  if (atual < TOTAL) {
    mostrar(atual + 1);
    if (topo.scrollIntoView) { topo.scrollIntoView({ block: 'start' }); }
    return;
  }
  document.getElementById('sucesso-msg').textContent =
    'Cadastramos a carga "' + valor('desc') + '" de ' + valor('co') + ' para ' + valor('cd') +
    '. Transportadoras verificadas poderão enviar propostas, e avisaremos pelo e-mail ' + valor('email') + '.';
  form.hidden = true;
  topo.hidden = true;
  var ok = document.getElementById('sucesso');
  ok.hidden = false;
  ok.focus();
});
btnVoltar.addEventListener('click', function () { mostrar(atual - 1); });
form.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'TEXTAREA') {
    e.preventDefault();
    btnAvancar.click();
  }
});
