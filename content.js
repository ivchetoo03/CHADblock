(async function () {
    const hostname = window.location.hostname;
    const api = typeof browser !== 'undefined' ? browser : chrome;

    const data = await api.storage.local.get(['staticCosmeticRules', 'customCosmeticRules', 'blockingEnabled', 'whitelist']);

    if (data.blockingEnabled === false) return;

    if (data.whitelist && data.whitelist.length > 0) {
        const isWhitelisted = data.whitelist.some(domain => {
            return hostname === domain || hostname.endsWith('.' + domain);
        });
        if (isWhitelisted) return;
    }

    const selectorsToBlock = new Set();
    const selectorsToKeep = new Set();

    function processRules(rules) {
        if (!rules) return;

        for (const rule of rules) {
            if (!rule.selector) continue;

            let isMatch = false;

            if (!rule.domains || rule.domains.length === 0) {
                isMatch = true;
            } else {
                isMatch = rule.domains.some(d => {
                    if (d.startsWith('~')) return false;
                    return hostname === d || hostname.endsWith('.' + d);
                });
            }

            if (isMatch) {
                if (rule.type === 'exception') {
                    selectorsToKeep.add(rule.selector);
                } else {
                    selectorsToBlock.add(rule.selector);
                }
            }
        }
    }

    processRules(data.staticCosmeticRules);
    processRules(data.customCosmeticRules);

    const finalSelectors = [];
    for (const selector of selectorsToBlock) {
        if (!selectorsToKeep.has(selector)) {
            finalSelectors.push(selector);
        }
    }

    if (finalSelectors.length === 0) return;

    const CHUNK_SIZE = 1000;
    let chunkIndex = 0;

    for (let i = 0; i < finalSelectors.length; i += CHUNK_SIZE) {
        const chunk = finalSelectors.slice(i, i + CHUNK_SIZE);
        const combinedCSS = chunk.join(',') + `{
            display:none!important;
            visibility:hidden!important;
            height:0!important;
            margin:0!important;
            padding:0!important;
        }`;

        const style = document.createElement('style');
        style.id = `chadblock-${chunkIndex++}`;
        style.textContent = combinedCSS;
        (document.head || document.documentElement).appendChild(style);
    }

    function removeAdElements() {
        const BATCH_SIZE = 50;
        let processed = 0;

        for (let i = 0; i < finalSelectors.length; i += BATCH_SIZE) {
            const batch = finalSelectors.slice(i, i + BATCH_SIZE);
            const selector = batch.join(',');

            try {
                const elements = document.querySelectorAll(selector);
                elements.forEach(el => {
                    if (el && el.parentNode) {
                        try { el.remove(); } catch (e) { }
                    }
                });
                processed += elements.length;
            } catch (e) { }
        }
    }

    function collapseEmptyContainers() {
        const adSelectors = '[class*="ad-"],[class*="ads-"],[id*="ad-"],[id*="banner"]';

        try {
            const containers = document.querySelectorAll(adSelectors);
            containers.forEach(container => {
                if (container.children.length === 0 ||
                    container.textContent.toLowerCase().includes('ads by google')) {
                    container.style.cssText = 'display:none!important;height:0!important;';
                    try { container.remove(); } catch (e) { }
                }
            });
        } catch (e) { }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            setTimeout(() => {
                removeAdElements();
                collapseEmptyContainers();
            }, 100);
        });
    } else {
        setTimeout(() => {
            removeAdElements();
            collapseEmptyContainers();
        }, 100);
    }

    if (document.body) {
        const observer = new MutationObserver(() => {
            clearTimeout(observer.timeout);
            observer.timeout = setTimeout(() => {
                collapseEmptyContainers();
            }, 500);
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    setInterval(() => {
        collapseEmptyContainers();
    }, 5000);

})();
