(function () {
    'use strict';

    const api = typeof browser !== 'undefined' ? browser : chrome;

    let blockingEnabled = true;
    api.storage.local.get(['blockingEnabled'], (data) => {
        blockingEnabled = data.blockingEnabled !== false;
    });

    const originalOpen = window.open;
    window.open = function (...args) {
        if (!blockingEnabled) {
            return originalOpen.apply(this, args);
        }
        return null;
    };

})();
