/* Socketra — paylaşılan ön yüz scriptleri */
(function () {
    document.querySelectorAll('[data-origin]').forEach(el => { el.textContent = location.origin; });
    // Giriş yapmış kullanıcı için nav linkini güncelle
    try {
        const token = localStorage.getItem('authToken');
        const userStr = localStorage.getItem('user');
        if (token && userStr) {
            const authLink = document.getElementById('authLink');
            if (authLink) { authLink.textContent = 'Panel'; authLink.href = '/dashboard'; }
        }
    } catch (e) { /* yoksay */ }

    // Mobil menü
    const toggle = document.getElementById('navToggle');
    const links = document.getElementById('navLinks');
    if (toggle && links) {
        toggle.addEventListener('click', () => links.classList.toggle('open'));
    }

    // Kod kopyalama butonları
    document.querySelectorAll('[data-copy]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const win = btn.closest('.code-window');
            const code = win && win.querySelector('pre');
            if (!code) return;
            const text = code.innerText;
            const done = () => {
                const original = btn.textContent;
                btn.textContent = 'Kopyalandı';
                btn.classList.add('copied');
                setTimeout(() => { btn.textContent = original; btn.classList.remove('copied'); }, 1600);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
            } else {
                fallbackCopy(text, done);
            }
        });
    });

    function fallbackCopy(text, cb) {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); cb(); } catch (e) { /* yoksay */ }
        document.body.removeChild(ta);
    }

})();
