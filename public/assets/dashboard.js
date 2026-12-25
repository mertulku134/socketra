import { $, api, header, number, stamp, status, element, showError } from './common.js';
async function refresh() {
    try {
        const { projects } = await api('/projects');
        $('error').textContent = '';
        $('count').textContent = projects.filter(p => p.status === 'active').length + ' / ' + projects.length;
        const sum = key => number(projects.reduce((n,p) => n + Number(p.stats[key]),0));
        $('clients').textContent = sum('connected_clients');
        $('messages').textContent = sum('total_messages');
        $('updated').textContent = 'Güncellendi ' + new Date().toLocaleTimeString('tr-TR');
        const list = $('projects');
        if (!projects.length) {
            list.innerHTML = '<div class="empty"><h2>Henüz proje yok</h2><p>İlk projen için bir ad seç. Bağlantı adresi ve örnek kod otomatik hazırlanır.</p><button class="btn btn-ghost">İlk projeyi oluştur</button></div>';
            list.querySelector('button').onclick = () => $('create').click();
            return;
        }
        list.innerHTML = '<div class="project-line columns"><span>Proje</span><span>Durum</span><span>Bağlantı</span><span>Mesaj</span><span>Son mesaj</span></div>';
        for (const p of projects) {
            const link = element('a','','project-line');
            link.href = '/project/' + p.id;
            const title = element('div',p.name);
            title.append(element('small','/project-' + p.id,'address'));
            link.append(title, status(p.status), element('span',number(p.stats.connected_clients),'qty clients'),
                element('span',number(p.stats.total_messages),'qty messages'), element('span',stamp(p.stats.last_message_at),'muted last'));
            list.append(link);
        }
    } catch (error) { showError(error); }
}
$('create').onclick = () => {
    $('formError').textContent = '';
    $('dialog').showModal();
};
$('cancel').onclick = () => $('dialog').close();
$('newProject').onsubmit = async e => {
    e.preventDefault();
    const submit = e.submitter;
    submit.disabled = true;
    try {
        const {project} = await api('/projects','POST',{name:$('name').value});
        location.assign('/project/' + project.id + '#setup');
    } catch (error) { $('formError').textContent = error.message; }
    finally { submit.disabled = false; }
};
$('host').textContent = location.host;
header().then(user => {
    if (!user) return;
    refresh();
    setInterval(() => { if (!document.hidden) refresh(); }, 15000);
}).catch(showError);
