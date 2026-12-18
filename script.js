// cargaAmerica - comportamento da página inicial (abas, login e animações)

var abas = document.querySelectorAll('.aba');
var paineis = document.querySelectorAll('.painel-cadastro');
function abrir(id) {
  abas.forEach(function (a) { a.setAttribute('aria-selected', a.dataset.alvo === id ? 'true' : 'false'); });
  paineis.forEach(function (p) { p.hidden = p.id !== 'painel-' + id; });
}
abas.forEach(function (a) { a.addEventListener('click', function () { abrir(a.dataset.alvo); }); });
document.querySelectorAll('[data-abrir]').forEach(function (l) {
  l.addEventListener('click', function () { abrir(l.dataset.abrir); });
});

// Janela de acesso (usuário e administrador)
var janela = document.getElementById('login');
document.querySelectorAll('[data-login]').forEach(function (b) {
  b.addEventListener('click', function () {
    document.getElementById('login-titulo').textContent =
      b.dataset.login === 'adm' ? 'Acesso do administrador' : 'Acesso do usuário';
    document.getElementById('login-aviso').textContent = '';
    janela.showModal();
  });
});
document.getElementById('login-fechar').addEventListener('click', function () { janela.close(); });
document.getElementById('form-login').addEventListener('submit', function (e) {
  e.preventDefault();
  document.getElementById('login-aviso').textContent = 'Dados enviados. A validação do login será feita quando a página for ligada ao servidor.';
});

// Animações ao rolar a página (desligadas se a pessoa pediu menos movimento)
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('anima');
  var observador = new IntersectionObserver(function (itens) {
    itens.forEach(function (item) {
      if (item.isIntersecting) {
        item.target.classList.add('visivel');
        observador.unobserve(item.target);
      }
    });
  }, { threshold: 0.2 });
  document.querySelectorAll('.paises, .passos, .frota').forEach(function (bloco) {
    Array.prototype.forEach.call(bloco.children, function (filho, i) { filho.style.setProperty('--i', i); });
    observador.observe(bloco);
  });
}
