(function () {
    const sidebarItems = Array.from(document.querySelectorAll('.sidebar .side-item'));
    const mobile = document.getElementById('mobileTabs');
    const panels = document.querySelectorAll('.panel');

    // Mobil sekmeleri kenar çubuğundan klonla
    sidebarItems.forEach(item => {
        const clone = item.cloneNode(true);
        clone.dataset.target = item.dataset.target;
        mobile.appendChild(clone);
    });

    const allItems = Array.from(document.querySelectorAll('.side-item'));

    function activate(target) {
        if (!document.getElementById(target)) return;
        allItems.forEach(i => i.classList.toggle('active', i.dataset.target === target));
        panels.forEach(p => p.classList.toggle('active', p.id === target));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        history.replaceState(null, '', '#' + target);
    }

    allItems.forEach(item => item.addEventListener('click', () => activate(item.dataset.target)));

    window.addEventListener('hashchange', () => activate(location.hash.slice(1)));
    const start = location.hash.slice(1);
    if (start) activate(start);
})();
