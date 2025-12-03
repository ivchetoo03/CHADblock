const api = typeof browser !== 'undefined' ? browser : chrome;

const RULE_ID_COOKIES = 1;
const RULE_ID_CUSTOM_START = 2000000;

api.runtime.onInstalled.addListener(async (details) => {
    if (details.reason === "install") {
        await api.storage.local.set({
            blockingEnabled: true,
            blockCookies: false,
            userFilters: []
        });

        await loadStaticCosmeticRules();
    }
});

async function loadStaticCosmeticRules() {
    const cosmeticFiles = [
        "rulesets/easylist_cosmetic.json",
        "rulesets/easyprivacy_cosmetic.json",
        "rulesets/antiadblockfilters_cosmetic.json",
        "rulesets/AdGuard Ukrainian_cosmetic.json"
    ];

    let allCosmeticRules = [];

    for (const file of cosmeticFiles) {
        try {
            const url = api.runtime.getURL(file);
            const resp = await fetch(url);
            const rules = await resp.json();
            allCosmeticRules = allCosmeticRules.concat(rules);
        } catch (e) {
        }
    }

    await api.storage.local.set({ staticCosmeticRules: allCosmeticRules });
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "SYNC_RULES") {
        syncCustomRules().then(() => {
            sendResponse({ success: true });
        }).catch((err) => {
            sendResponse({ success: false, error: err.message });
        });
        return true;
    }

    if (msg.type === "GET_STATUS") {
        api.storage.local.get(['blockingEnabled', 'blockCookies'], (data) => {
            sendResponse(data);
        });
        return true;
    }
});

async function syncCustomRules() {
    const data = await api.storage.local.get(['blockingEnabled', 'blockCookies', 'userFilters', 'blockingMode', 'enabledSystemFilters', 'whitelist']);

    const isBlockingOn = data.blockingEnabled !== false;
    const isCookiesOn = data.blockCookies === true;
    const mode = data.blockingMode || 'standard';
    const enabledSystemFilters = data.enabledSystemFilters || [
        'ruleset_easylist', 'ruleset_easyprivacy', 'ruleset_antiadblock', 'ruleset_adguard_ua'
    ];

    const allRulesets = [
        'ruleset_easylist', 'ruleset_easyprivacy', 'ruleset_antiadblock', 'ruleset_adguard_ua'
    ];

    if (!isBlockingOn) {
        await api.declarativeNetRequest.updateEnabledRulesets({
            disableRulesetIds: allRulesets
        });
    } else {
        const toEnable = enabledSystemFilters;
        const toDisable = allRulesets.filter(id => !enabledSystemFilters.includes(id));

        await api.declarativeNetRequest.updateEnabledRulesets({
            enableRulesetIds: toEnable,
            disableRulesetIds: toDisable
        });
    }

    const oldRules = await api.declarativeNetRequest.getDynamicRules();
    const oldRuleIds = oldRules.map(r => r.id);

    let newDynamicRules = [];
    let customCosmeticRules = [];

    if (isBlockingOn) {
        if (mode === 'aggressive') {
            newDynamicRules.push({
                id: 2,
                priority: 50,
                action: { type: "block" },
                condition: {
                    domainType: "thirdParty",
                    resourceTypes: ["script", "sub_frame", "object", "xmlhttprequest"],
                    urlFilter: "*"
                }
            });
        }

        if (isCookiesOn) {
            newDynamicRules.push({
                id: RULE_ID_COOKIES,
                priority: 1,
                action: {
                    type: "modifyHeaders",
                    requestHeaders: [{ header: "Cookie", operation: "remove" }],
                    responseHeaders: [{ header: "Set-Cookie", operation: "remove" }]
                },
                condition: {
                    domainType: "thirdParty",
                    resourceTypes: ["main_frame", "sub_frame", "script", "image", "xmlhttprequest", "media", "websocket", "other"],
                    urlFilter: "*"
                }
            });
        }

        if (data.whitelist && data.whitelist.length > 0) {
            data.whitelist.forEach((domain, index) => {
                newDynamicRules.push({
                    id: 1000 + index,
                    priority: 100,
                    action: { type: "allowAllRequests" },
                    condition: {
                        urlFilter: `||${domain}`,
                        resourceTypes: ["main_frame", "sub_frame"]
                    }
                });
            });
        }

        if (data.userFilters) {
            let ruleIdCounter = RULE_ID_CUSTOM_START;

            for (const list of data.userFilters) {
                if (list.enabled) {
                    if (list.rules) {
                        for (const rule of list.rules) {
                            const newRule = Object.assign({}, rule);
                            newRule.id = ruleIdCounter++;
                            newDynamicRules.push(newRule);
                        }
                    }
                    if (list.cosmeticRules) {
                        customCosmeticRules = customCosmeticRules.concat(list.cosmeticRules);
                    }
                }
            }
        }
    }

    await api.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: oldRuleIds,
        addRules: newDynamicRules
    });

    if (!isBlockingOn) {
        customCosmeticRules = [];
    }
    await api.storage.local.set({ customCosmeticRules: customCosmeticRules });
}