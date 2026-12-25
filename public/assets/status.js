import { $, api, header, element, status, stamp, showError } from './common.js';
header(false);
async function refresh() {
    try {
        const data = await api('/status');
        $('error').textContent = '';
        $('services').replaceChildren();
        for (const [name, value] of [['Socketra ' + data.version,data.server],['Redis',data.services.redis],['MySQL',data.services.mysql]]) {
            const row = element('div',name,'row service');
            row.append(status(value));
            $('services').append(row);
        }
        $('updated').textContent = 'Son kontrol ' + stamp(data.timestamp) + ' · ' + Math.floor(data.uptime.seconds / 60) + ' dakika önce başlatıldı';
    } catch (error) { $('services').textContent = 'Durum alınamadı'; showError(error); }
}
$('reload').onclick = refresh;
refresh();
setInterval(refresh,30000);
