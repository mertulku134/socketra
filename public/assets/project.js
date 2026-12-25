import { $, api, element, header, number, showError, stamp, status, token } from './common.js';

const id = Number(location.pathname.split('/').filter(Boolean).pop());
const base = '/projects/' + id;
let project;
let refreshTimer;
const sections = ['overview','clients','setup','settings'];

function route() {
    const page = sections.find(key => location.hash === '#' + key) || 'overview';
    for (const key of sections) {
        $(key).hidden = key !== page;
        document.querySelector('a[href="#' + key + '"]').classList.toggle('active',key === page);
    }
    $('error').textContent = '';
    window.scrollTo(0,0);
    hideKey();
    refresh();
}

async function refresh() {
    if (project.status !== 'active') {
        $('error').textContent = 'Proje aktif olmadığı için izleme kapalı.';
        return;
    }
    try {
        if (!$('overview').hidden) {
            const period = $('period').value;
            const [stats,chart] = await Promise.all([api(base + '/stats'),api(base + '/stats/' + period)]);
            if (period !== $('period').value) return;
            $('current').textContent = number(chart.current);
            $('total').textContent = number(stats.total_messages);
            $('last').textContent = stamp(stats.last_message_at);
            draw(chart);
        } else if (!$('clients').hidden) {
            const {clients} = await api(base + '/clients');
            $('connections').replaceChildren();
            if (!clients.length) $('connections').textContent = 'Şu anda bağlı istemci yok.';
            for (const client of clients) {
                const row = element('div','','row service');
                row.append(element('code',client.socketId),element('span',client.channels.join(', ') || 'Abonelik yok'),element('small',stamp(client.connectedAt)));
                $('connections').append(row);
            }
        }
    } catch (error) { showError(error); }
}

function draw(data) {
    const format = $('period').value === '7d' ? { day:'numeric', month:'short' } : { hour:'2-digit', minute:'2-digit' };
    data.labels = data.labels.map(value => value === 'Şimdi' ? value : new Date(value).toLocaleString('tr-TR',format));
    const container = $('chart');
    container.replaceChildren();
    $('summary').textContent = 'Zirve ' + number(data.peak) + '  ·  Ortalama ' + number(data.average);
    $('range').textContent = data.labels[0] + ' — Şimdi';
    if (data.labels.length === 1) {
        container.append(element('p','İlk geçmiş ölçümü bekleniyor. Kısa dönem verileri 5 dakikada bir kaydedilir.'));
        return;
    }
    data.connections.forEach((n,i) => {
        const bar = element('div','','bar');
        bar.style.height = Math.max(1,100 * n / (data.peak || 1)) + '%';
        bar.title = data.labels[i] + ' · ' + number(n) + ' bağlantı · ' + number(data.messages[i]) + ' toplam mesaj';
        container.append(bar);
    });
}

function monitor() {
    const stream = io('/monitor-' + id, { auth: { token: token() } });
    const log = $('events');
    stream.on('connect', () => $('signal').textContent = 'Bağlı');
    stream.on('disconnect', () => $('signal').textContent = 'Bağlantı kesildi');
    stream.on('connect_error', () => $('signal').textContent = 'İzleme bağlantısı kurulamadı');
    const labels = {
        'client-connected':'Bağlandı', 'client-disconnected':'Ayrıldı',
        'client-subscribed':'Katıldı', 'client-unsubscribed':'Abonelik bitti',
        'client-message':'Mesaj', 'redis-message':'Redis'
    };
    for (const [event,label] of Object.entries(labels)) {
        stream.on(event, data => {
            if (!log.childElementCount) log.textContent = '';
            const line = element('div','');
            line.append(element('time',new Date().toLocaleTimeString('tr-TR')), element('b',label),
                element('span',[data.channel,data.eventName,data.socketId].filter(Boolean).join(' · ')));
            log.prepend(line);
            if (log.childElementCount > 100) log.lastElementChild.remove();
            if (!refreshTimer) refreshTimer = setTimeout(() => { refreshTimer = null; refresh(); },5000);
        });
    }
    $('clear').onclick = () => log.replaceChildren();
}

function hideKey() {
    $('key').hidden = true;
    $('key').textContent = '';
    $('reveal').textContent = 'Göster';
}
$('reveal').onclick = () => {
    if (!$('key').hidden) return hideKey();
    $('key').textContent = project.app_key;
    $('key').hidden = false;
    $('reveal').textContent = 'Gizle';
};
$('rotate').onclick = async () => {
    if (!confirm('Önceki anahtarla yeni bağlantı kurulamayacak. Yenilensin mi?')) return;
    try {
        project.app_key = (await api(base + '/regenerate-key','POST')).app_key;
        hideKey();
        $('reveal').click();
    } catch (error) { showError(error); }
};
$('remove').onclick = async () => {
    if (prompt('İstatistikler dahil kalıcı olarak silmek için proje adını yaz: ' + project.name) !== project.name) return;
    try { await api(base,'DELETE'); location.replace('/dashboard'); }
    catch (error) { showError(error); }
};
$('authSettings').onsubmit = async e => {
    e.preventDefault();
    $('saved').textContent = '';
    $('error').textContent = '';
    try {
        await api(base + '/config','PUT',{config_key:'auth_endpoint',config_value:$('endpoint').value.trim()});
        $('saved').textContent = 'Kaydedildi.';
    } catch (error) { showError(error); }
};
async function start() {
    if (!await header()) return;
    project = (await api(base)).project;
    $('name').textContent = project.name;
    $('state').append(status(project.status));
    const address = location.origin + '/project-' + id;
    $('address').textContent = address;
    $('endpoint').value = project.config.auth_endpoint || '';
    $('snippet').textContent = `import { io } from 'socket.io-client';

const socket = io('${address}', { auth: { token: 'public-demo' } });
const channel = 'public-test';
socket.on('message-received', console.log);
socket.on('connect', () => {
    socket.emit('subscribe', { channel }, result => {
        if (result.ok) socket.emit('message', { channel, data: 'Merhaba' });
        else console.error(result.error);
    });
});`;
    $('period').onchange = refresh;
    $('reload').onclick = refresh;
    window.addEventListener('hashchange', route);
    route();
    if (project.status === 'active') {
        monitor();
        setInterval(() => { if (!document.hidden) refresh(); }, 30000);
    }
}
start().catch(showError);
