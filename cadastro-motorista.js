(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);

  const form = $('form-motorista');
  const etapas = [...form.querySelectorAll('.etapa-form')];
  const marcadores = [...document.querySelectorAll('.etapas li')];
  const aviso = $('cad-aviso'), voltar = $('voltar'), avancar = $('avancar');
  const cpf = $('m-cpf'), foto = $('m-foto'), senha = $('m-senha'), senha2 = $('m-senha2'), placa = $('v-placa');
  let atual = 0;

  // ---------- Etapas ----------
  function mostrarEtapa(i, mover = true) {
    atual = i;
    etapas.forEach((f, k) => { f.hidden = k !== i; });
    marcadores.forEach((m, k) => {
      m.classList.toggle('ativa', k === i);
      m.classList.toggle('feita', k < i);
      if (k === i) m.setAttribute('aria-current', 'step'); else m.removeAttribute('aria-current');
    });
    voltar.hidden = i === 0;
    avancar.textContent = i === etapas.length - 1 ? 'Cadastrar motorista' : 'Continuar';
    aviso.textContent = '';
    if (mover) {
      document.querySelector('.cad-conteudo').scrollIntoView({ behavior: 'smooth', block: 'start' });
      etapas[i].tabIndex = -1;
      etapas[i].focus({ preventScroll: true }); // leitor de tela anuncia o título da etapa
    }
  }

  // Confere os campos da etapa e mostra o primeiro problema
  function validarEtapa(i) {
    for (const c of etapas[i].querySelectorAll('input, select')) {
      if (c.checkValidity()) continue;
      const rotulo = (document.querySelector(`label[for="${c.id}"]`)?.textContent || 'Campo').split('(')[0].trim();
      aviso.textContent = `${rotulo}: ${c.validationMessage || 'confira este campo.'}`;
      c.focus();
      return false;
    }
    aviso.textContent = '';
    return true;
  }

  avancar.addEventListener('click', () => {
    if (!validarEtapa(atual)) return;
    if (atual < etapas.length - 1) mostrarEtapa(atual + 1); else concluir();
  });
  voltar.addEventListener('click', () => mostrarEtapa(atual - 1));

  // Enter nos campos avança em vez de enviar o formulário
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    if (['file', 'checkbox'].includes(e.target.type)) return;
    e.preventDefault();
    avancar.click();
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  function concluir() {
    // Demonstração: aqui você envia os dados ao servidor, por exemplo
    // fetch('/api/motoristas', { method: 'POST', body: new FormData(form) })
    // O servidor precisa conferir tudo de novo e guardar a senha somente como hash.
    const nome = $('m-nome').value.trim();
    $('sucesso-msg').textContent = `${nome}, recebemos o seu cadastro e o do veículo ${placa.value}. Quando o servidor estiver ligado, você poderá entrar e ver as cargas disponíveis. (Demonstração: os dados ainda não foram enviados.)`;
    form.hidden = true;
    document.querySelector('.etapas').hidden = true;
    $('tem-login').hidden = true;
    $('sucesso').hidden = false;
    $('sucesso').focus();
  }

  // ---------- Campos do motorista ----------
  const hoje = new Date();
  $('m-validade').min = new Date(hoje - hoje.getTimezoneOffset() * 60000).toISOString().slice(0, 10); // não aceita CNH vencida

  function cpfValido(valor) {
    const n = valor.replace(/\D/g, '');
    if (n.length !== 11 || /^(\d)\1{10}$/.test(n)) return false;
    return [9, 10].every((t) => {
      let soma = 0;
      for (let i = 0; i < t; i++) soma += Number(n[i]) * (t + 1 - i);
      return (soma * 10) % 11 % 10 === Number(n[t]);
    });
  }
  cpf.addEventListener('input', () => {
    cpf.value = cpf.value.replace(/\D/g, '').slice(0, 11)
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    cpf.setCustomValidity(cpfValido(cpf.value) ? '' : 'CPF inválido. Confira os números.');
  });

  $('m-cnh').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); });

  function conferirSenhas() { senha2.setCustomValidity(senha.value === senha2.value ? '' : 'As senhas não são iguais.'); }
  senha.addEventListener('input', conferirSenhas);
  senha2.addEventListener('input', conferirSenhas);

  function mostrarFoto(url) {
    const img = $('foto-img');
    if (img.src) URL.revokeObjectURL(img.src);
    if (url) img.src = url; else img.removeAttribute('src');
    img.hidden = !url;
    $('foto-vazia').hidden = !!url;
  }
  foto.addEventListener('change', () => {
    const arquivo = foto.files[0];
    const ok = arquivo && ['image/jpeg', 'image/png'].includes(arquivo.type) && arquivo.size <= 5 * 1024 * 1024;
    foto.setCustomValidity(!arquivo || ok ? '' : 'Escolha uma foto JPG ou PNG de até 5 MB.');
    mostrarFoto(ok ? URL.createObjectURL(arquivo) : null);
    if (arquivo && !ok) foto.reportValidity();
  });

  // ---------- Campos do veículo ----------
  $('v-ano').max = hoje.getFullYear() + 1; // modelos do ano seguinte já são vendidos no fim do ano
  placa.addEventListener('input', () => {
    placa.value = placa.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7);
  });

  mostrarEtapa(0, false);
})();