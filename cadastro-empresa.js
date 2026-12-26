// cargaAmerica - tela de cadastro da empresa (4 etapas)
var form = document.getElementById('form-empresa');
var etapas = form.querySelectorAll('.etapa-form');
var marcadores = document.querySelectorAll('.etapas li');
var btnVoltar = document.getElementById('voltar');
var btnAvancar = document.getElementById('avancar');
var aviso = document.getElementById('cad-aviso');
var atual = 1;
var TOTAL = etapas.length;

// Nome do documento fiscal muda conforme o país
var documentos = {
  'Argentina': 'CUIT', 'Bolívia': 'NIT', 'Brasil': 'CNPJ', 'Chile': 'RUT', 'Colômbia': 'NIT',
  'Equador': 'RUC', 'Guiana': 'TIN', 'Paraguai': 'RUC', 'Peru': 'RUC', 'Suriname': 'Registro fiscal',
  'Uruguai': 'RUT', 'Venezuela': 'RIF'
};
document.getElementById('pais').value = 'Brasil';
document.getElementById('pais').addEventListener('change', function () {
  document.getElementById('doc-rotulo').textContent = documentos[this.value] || 'Registro fiscal';
});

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
  btnAvancar.textContent = n === TOTAL ? 'Finalizar cadastro' : 'Continuar';
  aviso.textContent = '';
}

// Confere os campos da etapa atual antes de seguir
function etapaValida() {
  var campos = etapas[atual - 1].querySelectorAll('input, select');
  for (var i = 0; i < campos.length; i++) {
    if (!campos[i].checkValidity()) { campos[i].reportValidity(); return false; }
  }
  var etapa = etapas[atual - 1];
  if (etapa.querySelector('input[name=rota]') && !etapa.querySelector('input[name=rota]:checked')) {
    aviso.textContent = 'Escolha pelo menos um país em que a empresa opera.';
    return false;
  }
  if (etapa.querySelector('#senha') && document.getElementById('senha').value !== document.getElementById('senha2').value) {
    aviso.textContent = 'As senhas não são iguais. Digite novamente.';
    return false;
  }
  return true;
}

btnAvancar.addEventListener('click', function () {
  if (!etapaValida()) { return; }
  if (atual < TOTAL) {
    mostrar(atual + 1);
    document.querySelector('.etapas').scrollIntoView({ block: 'start' });
    return;
  }
  var nome = document.getElementById('fantasia').value || document.getElementById('razao').value;
  document.getElementById('sucesso-msg').textContent =
    'Recebemos o cadastro de ' + nome + '. A equipe do cargaAmérica vai analisar os dados e entrar em contato pelo e-mail ' +
    document.getElementById('email').value + '.';
  form.hidden = true;
  document.querySelector('.etapas').hidden = true;
  var ok = document.getElementById('sucesso');
  ok.hidden = false;
  ok.focus();
});
btnVoltar.addEventListener('click', function () { mostrar(atual - 1); });
form.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); btnAvancar.click(); }
});
