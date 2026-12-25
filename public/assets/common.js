export const $ = id => document.getElementById(id);
export const number = n => Number(n).toLocaleString('tr-TR');
export const stamp = date => date ? new Date(date).toLocaleString('tr-TR') : '—';
export const token = () => localStorage.getItem('authToken');
export function element(tag, text, className) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
}
function leave() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    location.replace('/auth');
}
export async function api(path, method = 'GET', data) {
    const headers = { 'Content-Type': 'application/json' };
    if (token()) headers.Authorization = 'Bearer ' + token();
    const response = await fetch('/api' + path, { method, headers, body: JSON.stringify(data) });
    if (response.status === 401 && path !== '/auth/login') leave();
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || (response.status === 429 ? 'Çok fazla istek. Biraz bekleyin.' : 'İstek tamamlanamadı.'));
    return body;
}
export function showError(error) {
    $('error').textContent = error.message;
}
export async function header(requireLogin = true) {
    if (requireLogin && !token()) return leave();
    const user = requireLogin ? (await api('/auth/me')).user : null;
    $('top').className = 'nav';
    $('top').innerHTML = `<nav class="container nav-inner">
        <a href="/dashboard" class="brand"><span class="dot"></span>Socketra</a>
        <div class="nav-links" id="links">
            <a href="/dashboard">Projeler</a><a href="/docs">Dokümantasyon</a><a href="/status">Durum</a>
            ${user?.is_admin ? '<a href="/admin">Yönetim</a>' : ''}
            ${user ? '<button class="btn btn-ghost btn-sm" id="logout">Çıkış</button>' : '<a href="/auth">Oturum aç</a>'}
        </div><button class="nav-toggle" aria-expanded="false">Menü</button></nav>`;
    for (const a of $('links').querySelectorAll('a')) {
        if (a.pathname === location.pathname) a.className = 'active';
    }
    document.querySelector('.nav-toggle').onclick = e => e.target.setAttribute('aria-expanded', $('links').classList.toggle('open'));
    if (user) {
        $('logout').title = user.email;
        $('logout').onclick = async () => {
            try { await api('/auth/logout', 'POST'); } finally { leave(); }
        };
    }
    return user;
}
export function status(value) {
    const active = ['online','active'].includes(value);
    const labels = { online:'Çalışıyor', offline:'Çevrimdışı', degraded:'Kısmi kesinti', active:'Aktif', inactive:'Pasif', suspended:'Askıda' };
    return element('span', labels[value] || value, active ? 'state ok' : 'state');
}
