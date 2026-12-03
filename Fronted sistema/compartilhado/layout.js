(function () {
    function prepararLayout() {
        try {
            var admin = JSON.parse(sessionStorage.getItem('admin') || 'null');
            var inicial = admin && admin.nome ? admin.nome.trim().charAt(0).toUpperCase() : '?';
            ['sidebarInicial', 'modalInicial'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.textContent = inicial;
            });
        } catch (e) { }

        document.querySelectorAll('.sidebar nav a').forEach(function (link) {
            var texto = link.querySelector('.nav-text');
            if (texto && !link.hasAttribute('data-tip')) link.setAttribute('data-tip', texto.textContent.trim());
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', prepararLayout);
    else prepararLayout();
})();
