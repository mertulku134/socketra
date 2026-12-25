function getAuthToken() { return localStorage.getItem('authToken'); }
function headers() {
    const t = getAuthToken();
    return { 'Content-Type': 'application/json', 'Authorization': t ? `Bearer ${t}` : '' };
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
function toast(msg, isErr) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.className = 'toast show' + (isErr ? ' err' : '');
    setTimeout(() => { t.className = 'toast' + (isErr ? ' err' : ''); }, 2600);
}
function fmtDate(d) { return d ? new Date(d).toLocaleDateString('tr-TR') : '-'; }
function statusBadge(s) {
    const label = s === 'active' ? 'Aktif' : s === 'inactive' ? 'Pasif' : 'Askıya Alındı';
    const cls = s === 'active' ? 'st-active' : s === 'inactive' ? 'st-inactive' : 'st-suspended';
    return `<span class="st ${cls}">${label}</span>`;
}

async function gate() {
    const token = getAuthToken();
    if (!token) { window.location.href = '/auth'; return false; }
    try {
        const r = await fetch('/api/auth/me', { headers: headers() });
        if (!r.ok) { window.location.href = '/auth'; return false; }
        const { user } = await r.json();
        if (Number(user.is_admin) !== 1) { window.location.href = '/dashboard'; return false; }
        return true;
    } catch (e) { window.location.href = '/auth'; return false; }
}

async function loadStats() {
    try {
        const r = await fetch('/api/admin/stats', { headers: headers() });
        const d = await r.json();
        document.getElementById('s-users').textContent = d.users ?? 0;
        document.getElementById('s-projects').textContent = d.projects ?? 0;
        document.getElementById('s-active').textContent = d.active_projects ?? 0;
        document.getElementById('s-clients').textContent = d.connected_clients ?? 0;
        document.getElementById('s-messages').textContent = d.total_messages ?? 0;
    } catch (e) { toast('İstatistikler alınamadı', true); }
}

async function loadProjects() {
    const body = document.getElementById('projectsBody');
    try {
        const r = await fetch('/api/admin/projects', { headers: headers() });
        const { projects } = await r.json();
        if (!projects.length) { body.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:30px;">Proje yok</td></tr>'; return; }
        body.innerHTML = projects.map(p => `
            <tr data-id="${p.id}">
                <td style="font-weight:600;">${esc(p.name)}</td>
                <td>${esc(p.owner_name)}<div style="color:var(--muted-2);font-size:0.8rem;">${esc(p.owner_email)}</div></td>
                <td>
                    <select class="mini status-sel">
                        <option value="active"${p.status==='active'?' selected':''}>Aktif</option>
                        <option value="inactive"${p.status==='inactive'?' selected':''}>Pasif</option>
                        <option value="suspended"${p.status==='suspended'?' selected':''}>Askıya Alındı</option>
                    </select>
                </td>
                <td class="v">${p.connected_clients || 0}</td>
                <td>${p.total_messages || 0}</td>
                <td style="color:var(--muted-2);">${fmtDate(p.created_at)}</td>
                <td><button class="icon-btn del-btn" title="Sil"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg></button></td>
            </tr>
        `).join('');

        body.querySelectorAll('tr[data-id]').forEach(row => {
            const id = row.getAttribute('data-id');
            row.querySelector('.status-sel').addEventListener('change', async (e) => {
                const status = e.target.value;
                try {
                    const rr = await fetch(`/api/admin/projects/${id}/status`, { method: 'PATCH', headers: headers(), body: JSON.stringify({ status }) });
                    if (!rr.ok) throw new Error();
                    toast('Durum güncellendi');
                } catch { toast('Durum güncellenemedi', true); }
            });
            row.querySelector('.del-btn').addEventListener('click', async () => {
                if (!confirm('Bu projeyi kalıcı olarak silmek istiyor musunuz?')) return;
                try {
                    const rr = await fetch(`/api/admin/projects/${id}`, { method: 'DELETE', headers: headers() });
                    if (!rr.ok) throw new Error();
                    row.remove(); toast('Proje silindi'); loadStats();
                } catch { toast('Proje silinemedi', true); }
            });
        });
    } catch (e) { body.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--accent-red);padding:30px;">Projeler yüklenemedi</td></tr>'; }
}

async function loadUsers() {
    const body = document.getElementById('usersBody');
    try {
        const r = await fetch('/api/admin/users', { headers: headers() });
        const { users } = await r.json();
        body.innerHTML = users.map(u => `
            <tr>
                <td style="font-weight:600;">${esc(u.name)}</td>
                <td>${esc(u.email)}</td>
                <td>${Number(u.is_admin)===1 ? '<span class="st" style="background:rgba(192,132,252,0.14);color:var(--brand-3);">Admin</span>' : '<span style="color:var(--muted-2);">Üye</span>'}</td>
                <td>${u.project_count || 0}</td>
                <td style="color:var(--muted-2);">${fmtDate(u.created_at)}</td>
            </tr>
        `).join('');
    } catch (e) { body.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--accent-red);padding:30px;">Kullanıcılar yüklenemedi</td></tr>'; }
}

// --- CORS ---
function addCorsRow(value) {
    const wrap = document.getElementById('corsRows');
    const row = document.createElement('div');
    row.className = 'cors-row';
    row.innerHTML = `<input type="text" placeholder="https://site.com" value="${esc(value || '')}"><button class="icon-btn" type="button" title="Kaldır"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button>`;
    row.querySelector('button').addEventListener('click', () => row.remove());
    wrap.appendChild(row);
}

async function loadCors() {
    try {
        const r = await fetch('/api/admin/cors', { headers: headers() });
        const d = await r.json();
        document.getElementById('corsRows').innerHTML = '';
        (d.origins || []).forEach(o => addCorsRow(o));
        if (!(d.origins || []).length) addCorsRow('');
        document.getElementById('corsDefaults').innerHTML = (d.defaults || []).map(o => `<span class="chip">${esc(o)}</span>`).join('');
    } catch (e) { toast('CORS ayarları alınamadı', true); }
}

document.getElementById('corsAddBtn').addEventListener('click', () => addCorsRow(''));
document.getElementById('corsSaveBtn').addEventListener('click', async () => {
    const origins = [...document.querySelectorAll('#corsRows input')].map(i => i.value.trim()).filter(Boolean);
    try {
        const r = await fetch('/api/admin/cors', { method: 'PUT', headers: headers(), body: JSON.stringify({ origins }) });
        const d = await r.json();
        if (!r.ok) { toast(d.error || 'Kaydedilemedi', true); return; }
        toast('CORS ayarları kaydedildi');
        loadCors();
    } catch (e) { toast('Bir hata oluştu', true); }
});

// --- Sekmeler ---
document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === target));
    });
});

// Çıkış + mobil menü
document.getElementById('logoutBtn').addEventListener('click', async (e) => {
    e.preventDefault();
    try { await fetch('/api/auth/logout', { method: 'POST', headers: headers() }); } catch {}
    localStorage.removeItem('authToken'); localStorage.removeItem('user');
    window.location.href = '/auth';
});
document.getElementById('navToggle').addEventListener('click', () => document.getElementById('navLinks').classList.toggle('open'));

gate().then((ok) => {
    if (!ok) return;
    document.getElementById('gate').style.display = 'none';
    document.getElementById('adminContent').style.display = 'block';
    loadStats();
    loadProjects();
    loadUsers();
    loadCors();
});
