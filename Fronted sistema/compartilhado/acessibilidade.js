function setFonte(tamanho) {
    var html = document.documentElement;
    html.style.fontSize = '';
    localStorage.removeItem('escala-fonte');
    html.classList.remove('fonte-grande', 'fonte-extra');
    if (tamanho === 'grande') html.classList.add('fonte-grande');
    else if (tamanho === 'extra') html.classList.add('fonte-extra');
    localStorage.setItem('tamanho-fonte', tamanho);
    atualizarBtnsFonte(tamanho);
}

function atualizarBtnsFonte(tamanho) {
    document.querySelectorAll('.btn-fonte').forEach(function (btn) {
        btn.classList.toggle('ativo', btn.dataset.size === tamanho);
    });
}

function setEscalaFonte(valor) {
    var pct  = Number(valor) || 100;
    var html = document.documentElement;
    html.classList.remove('fonte-grande', 'fonte-extra');
    html.style.fontSize = pct + '%';
    localStorage.setItem('escala-fonte', pct);
    localStorage.setItem('tamanho-fonte', pct >= 120 ? 'extra' : pct >= 110 ? 'grande' : 'normal');
    atualizarSliderFonte(pct);
}

function atualizarSliderFonte(pct) {
    var slider = document.getElementById('sliderFonte');
    var saida  = document.getElementById('valorFonte');
    if (!slider) return;
    slider.value = pct;
    var min = Number(slider.min), max = Number(slider.max);
    slider.style.setProperty('--p', ((pct - min) / (max - min) * 100) + '%');
    if (saida) saida.textContent = pct + '%';
}

function escalaFonteAtual() {
    var salva = localStorage.getItem('escala-fonte');
    if (salva) return Number(salva);
    var nivel = localStorage.getItem('tamanho-fonte');
    return nivel === 'extra' ? 125 : nivel === 'grande' ? 110 : 100;
}

document.addEventListener('DOMContentLoaded', function () {
    var tamanho = localStorage.getItem('tamanho-fonte') || 'normal';
    atualizarBtnsFonte(tamanho);
    atualizarSliderFonte(escalaFonteAtual());
});
