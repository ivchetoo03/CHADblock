let currentFiltersState = [];
let allFiltersDisplay = [];
let whitelist = [];

const api = typeof browser !== 'undefined' ? browser : chrome;

const SYSTEM_FILTERS = [
    { id: 'ruleset_easylist', name: 'EasyList (Ads)', isSystem: true, stats: { network: 53055, cosmetic: 23477 } },
    { id: 'ruleset_easyprivacy', name: 'EasyPrivacy (Tracking)', isSystem: true, stats: { network: 54538, cosmetic: 30 } },
    { id: 'ruleset_antiadblock', name: 'Anti-Adblock', isSystem: true, stats: { network: 1483, cosmetic: 441 } },
    { id: 'ruleset_adguard_ua', name: 'AdGuard Ukrainian', isSystem: true, stats: { network: 3411, cosmetic: 1784 } }
];

document.addEventListener('DOMContentLoaded', async () => {
    const data = await api.storage.local.get(['blockingEnabled', 'blockCookies', 'userFilters', 'whitelist', 'enabledSystemFilters']);

    const powerBtn = document.getElementById('power-btn');
    const isMasterOn = data.blockingEnabled !== false;

    if (isMasterOn) {
        powerBtn.classList.add('active');
        document.getElementById('block-text').innerText = "Увімкнено";
    } else {
        powerBtn.classList.remove('active');
        document.getElementById('block-text').innerText = "Вимкнено";
    }

    const cookieCheck = document.getElementById('cookie-check');
    if (cookieCheck) {
        cookieCheck.checked = !!data.blockCookies;
    }

    whitelist = data.whitelist || [];
    currentFiltersState = data.userFilters || [];

    if (!data.enabledSystemFilters) {
        const defaultEnabled = SYSTEM_FILTERS.map(f => f.id);
        await api.storage.local.set({ enabledSystemFilters: defaultEnabled });
    }

    setupNavigation();
    setupEnterKeySupport();
    setupSmileyModes();
    setupMainListeners();

    await loadAndRenderFilters();
    renderWhitelist();
});

function setupMainListeners() {
    const powerBtn = document.getElementById('power-btn');
    if (powerBtn) {
        powerBtn.onclick = async () => {
            const isActive = powerBtn.classList.toggle('active');

            const statusText = document.getElementById('block-text');
            if (statusText) statusText.innerText = isActive ? "Увімкнено" : "Вимкнено";

            await api.storage.local.set({ blockingEnabled: isActive });

            api.runtime.sendMessage({ type: "SYNC_RULES" }, (response) => {
                setTimeout(reloadActiveTab, 100);
            });
        };
    }

    const cookieCheck = document.getElementById('cookie-check');
    if (cookieCheck) {
        cookieCheck.onchange = async (e) => {
            const isChecked = e.target.checked;

            await api.storage.local.set({ blockCookies: isChecked });

            api.runtime.sendMessage({ type: "SYNC_RULES" }, (response) => {
                setTimeout(reloadActiveTab, 100);
            });
        };
    }
}

async function loadAndRenderFilters() {
    const data = await api.storage.local.get(['enabledSystemFilters', 'userFilters']);
    const enabledSystemIds = data.enabledSystemFilters || SYSTEM_FILTERS.map(f => f.id);
    currentFiltersState = data.userFilters || [];

    allFiltersDisplay = [];

    SYSTEM_FILTERS.forEach(f => {
        allFiltersDisplay.push({
            ...f,
            enabled: enabledSystemIds.includes(f.id),
            count: 'System'
        });
    });

    if (currentFiltersState) {
        currentFiltersState.forEach((f, index) => {
            allFiltersDisplay.push({
                ...f,
                isSystem: false,
                originalIndex: index
            });
        });
    }

    renderFiltersList(allFiltersDisplay);
}

function renderFiltersList(filters) {
    const container = document.getElementById('filters-container');
    container.innerHTML = '';

    if (!filters || filters.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#999; margin-top:20px;">Список порожній.</p>';
        return;
    }

    filters.forEach((filter, index) => {
        const div = document.createElement('div');
        div.className = 'filter-row';

        const actionBtnsHtml = filter.isSystem ? '' : `
            <button class="edit-btn" data-index="${index}" style="margin-right:6px;">
                <img class="edit-icon" src="icons/edit-icon.png" width="20" height="20">
            </button>
            <button class="del-btn" data-index="${index}" style="margin-right:10px;">
                <img class="del-icon" src="icons/trash-icon.png" width="20" height="20">
            </button>`;

        div.innerHTML = `
            <div style="flex-grow:1; overflow:hidden;">
                <div style="font-weight:bold; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${filter.name}</div>
                <div style="font-size:12px; color:#666">
                    ${filter.isSystem
                ? (filter.stats ? `Мережеві: ${filter.stats.network}, Косметичні: ${filter.stats.cosmetic}` : 'Вбудований')
                : (filter.count + ' правил')}
                </div>
            </div>
            ${actionBtnsHtml}
            <label class="switch">
                <input type="checkbox" ${filter.enabled ? 'checked' : ''}>
                <span class="slider round"></span>
            </label>
        `;

        const checkbox = div.querySelector('input');
        checkbox.addEventListener('change', async (e) => {
            const isChecked = e.target.checked;

            if (filter.isSystem) {
                const data = await api.storage.local.get('enabledSystemFilters');
                let list = data.enabledSystemFilters || [];

                if (isChecked) {
                    if (!list.includes(filter.id)) list.push(filter.id);
                } else {
                    list = list.filter(id => id !== filter.id);
                }

                await api.storage.local.set({ enabledSystemFilters: list });
                api.runtime.sendMessage({ type: "SYNC_RULES" });

            } else {
                currentFiltersState[filter.originalIndex].enabled = isChecked;
                await api.storage.local.set({ userFilters: currentFiltersState });
                api.runtime.sendMessage({ type: "SYNC_RULES" });
            }
        });

        if (!filter.isSystem) {
            const delBtn = div.querySelector('.del-btn');
            if (delBtn) {
                delBtn.addEventListener('click', async () => {
                    const confirmed = await showConfirm(
                        "Видалити список?",
                        `Видалити фільтр "${filter.name}"?`
                    );

                    if (confirmed) {
                        currentFiltersState.splice(filter.originalIndex, 1);
                        await api.storage.local.set({ userFilters: currentFiltersState });
                        api.runtime.sendMessage({ type: "SYNC_RULES" });
                        await loadAndRenderFilters();
                    }
                });
            }

            const editBtn = div.querySelector('.edit-btn');
            if (editBtn) {
                editBtn.addEventListener('click', () => {
                    const filterData = currentFiltersState[filter.originalIndex];
                    if (filterData) {
                        editingFilterIndex = filter.originalIndex;
                        document.getElementById('editor-title').textContent = 'Редагувати фільтр';
                        document.getElementById('filter-name-input').value = filterData.name;

                        const rulesText = convertRulesToText(filterData);
                        document.getElementById('filter-rules-input').value = rulesText;

                        showScreen('screen-filter-editor');
                    }
                });
            }
        }

        container.appendChild(div);
    });
}

const importBtn = document.getElementById('btn-import');
if (importBtn) {
    importBtn.onclick = () => showScreen('screen-import');
}

const dropArea = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const browseBtn = document.querySelector('.browse-btn');
const statusTxt = document.getElementById('import-status');

if (dropArea && fileInput) {
    browseBtn.onclick = () => fileInput.click();
    dropArea.onclick = (e) => { if (e.target !== browseBtn) fileInput.click(); }

    dropArea.addEventListener('dragover', (e) => { e.preventDefault(); dropArea.classList.add('active'); });
    dropArea.addEventListener('dragleave', () => dropArea.classList.remove('active'));
    dropArea.addEventListener('drop', (e) => {
        e.preventDefault();
        dropArea.classList.remove('active');
        handleFile(e.dataTransfer.files[0]);
    });

    fileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));
}

function handleFile(file) {
    if (!file || !file.name.endsWith('.txt')) {
        statusTxt.innerText = "❌ Тільки .txt файли!";
        statusTxt.style.color = "red";
        return;
    }
    statusTxt.innerText = "⏳ Обробка...";
    statusTxt.style.color = "#666";

    const reader = new FileReader();
    reader.onload = async (event) => {
        const parsed = parseFilterList(event.target.result);

        if (parsed.networkRules.length === 0 && parsed.cosmeticRules.length === 0) {
            statusTxt.innerText = "❌ Файл порожній або формат невірний";
            statusTxt.style.color = "red";
            return;
        }

        api.storage.local.get("userFilters", (data) => {
            let currentFilters = data.userFilters || [];
            currentFilters.push({
                name: file.name.replace(/\.txt$/, ""),
                enabled: true,
                rules: parsed.networkRules,
                cosmeticRules: parsed.cosmeticRules,
                count: parsed.networkRules.length + parsed.cosmeticRules.length,
                isPreinstalled: false
            });

            api.storage.local.set({ "userFilters": currentFilters }, () => {
                statusTxt.innerText = `✅ Додано!`;
                statusTxt.style.color = "green";

                setTimeout(() => {
                    statusTxt.innerText = "";
                    showScreen('screen-filters');
                }, 1000);
            });
        });
    };
    reader.readAsText(file);
}

api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.userFilters) {
        currentFiltersState = changes.userFilters.newValue;
        loadAndRenderFilters();
        api.runtime.sendMessage({ type: "SYNC_RULES" });
    }
});

function renderWhitelist() {
    const container = document.getElementById('whitelist-container');
    container.innerHTML = '';

    if (whitelist.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#999; margin-top:20px">Список порожній</p>';
        return;
    }

    whitelist.forEach((domain, index) => {
        const div = document.createElement('div');
        div.className = 'filter-row';
        div.innerHTML = `
            <span style="font-weight:500; margin-left:10px;">${domain}</span>
            <button class="del-btn" style="margin-right:10px;">🗑️</button>
        `;

        div.querySelector('.del-btn').addEventListener('click', async () => {
            whitelist.splice(index, 1);
            await saveWhitelist();
            renderWhitelist();
        });

        container.appendChild(div);
    });
}

const btnAddWhitelist = document.getElementById('btn-add-whitelist');
if (btnAddWhitelist) {
    btnAddWhitelist.addEventListener('click', async () => {
        const input = document.getElementById('whitelist-input');
        const rawValue = input.value.trim().toLowerCase();

        if (!rawValue) return;

        let domain = rawValue.replace(/^(?:https?:\/\/)?(?:www\.)?/i, "").split('/')[0];

        if (whitelist.includes(domain)) {
            alert("Цей сайт вже є!");
            return;
        }

        whitelist.push(domain);
        input.value = '';

        await saveWhitelist();
        renderWhitelist();
    });
}

async function saveWhitelist() {
    await api.storage.local.set({ whitelist: whitelist });
    api.runtime.sendMessage({ type: "SYNC_RULES" });
}

function setupNavigation() {
    const setClick = (id, handler) => {
        const el = document.getElementById(id);
        if (el) el.onclick = handler;
    };

    setClick('btn-settings', () => showScreen('screen-settings'));
    setClick('btn-go-filters', () => showScreen('screen-filters'));
    setClick('btn-go-whitelist', () => showScreen('screen-whitelist'));

    document.querySelectorAll('.back-btn').forEach(btn => {
        btn.onclick = async () => {
            const currentScreen = btn.closest('.screen');
            if (currentScreen && currentScreen.id === 'screen-filters') {
                await api.storage.local.set({ userFilters: currentFiltersState });
                api.runtime.sendMessage({ type: 'SYNC_RULES' });
            }
            showScreen(btn.dataset.to);
        };
    });
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const screen = document.getElementById(screenId);
    if (screen) screen.classList.add('active');
}

function setupEnterKeySupport() {
    const wlInput = document.getElementById('whitelist-input');
    const wlBtn = document.getElementById('btn-add-whitelist');

    if (wlInput && wlBtn) {
        wlInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                wlBtn.click();
            }
        });
    }
}

function reloadActiveTab() {
    api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].id) {
            api.tabs.reload(tabs[0].id);
        }
    });
}

function showConfirm(title, text) {
    return new Promise((resolve) => {
        const modal = document.getElementById('confirm-modal');
        const titleEl = document.getElementById('confirm-title');
        const textEl = document.getElementById('confirm-text');
        const btnOk = document.getElementById('modal-btn-ok');
        const btnCancel = document.getElementById('modal-btn-cancel');

        titleEl.innerText = title;
        textEl.innerText = text;
        modal.style.display = "flex";

        const newBtnOk = btnOk.cloneNode(true);
        const newBtnCancel = btnCancel.cloneNode(true);
        btnOk.replaceWith(newBtnOk);
        btnCancel.replaceWith(newBtnCancel);

        newBtnOk.onclick = () => {
            modal.style.display = "none";
            resolve(true);
        };

        newBtnCancel.onclick = () => {
            modal.style.display = "none";
            resolve(false);
        };
    });
}

function setupSmileyModes() {
    const standardBtn = document.getElementById('mode-standard');
    const aggressiveBtn = document.getElementById('mode-aggressive');
    const descText = document.getElementById('mode-description');

    if (!standardBtn || !aggressiveBtn) return;

    const descriptions = {
        standard: "Блокує рекламу зі списків. Сайти працюють стабільно.",
        aggressive: "Блокує ВСІ сторонні скрипти. Максимальна швидкість, але може ламати сайти."
    };

    function updateSmileyUI(mode) {
        standardBtn.classList.remove('active');
        aggressiveBtn.classList.remove('active');

        if (mode === 'aggressive') {
            aggressiveBtn.classList.add('active');
            descText.innerText = descriptions.aggressive;
        } else {
            standardBtn.classList.add('active');
            descText.innerText = descriptions.standard;
        }
    }

    const handleModeClick = async (newMode) => {
        updateSmileyUI(newMode);

        await api.storage.local.set({ blockingMode: newMode });

        api.runtime.sendMessage({ type: "SYNC_RULES" });
    };

    standardBtn.addEventListener('click', () => handleModeClick('standard'));
    aggressiveBtn.addEventListener('click', () => handleModeClick('aggressive'));

    api.storage.local.get('blockingMode', (data) => {
        const currentMode = data.blockingMode || 'standard';
        updateSmileyUI(currentMode);
    });
}

let editingFilterIndex = null;

document.getElementById('btn-add-filter')?.addEventListener('click', () => {
    editingFilterIndex = null;
    document.getElementById('editor-title').textContent = 'Додати фільтр';
    document.getElementById('filter-name-input').value = '';
    document.getElementById('filter-rules-input').value = '';
    showScreen('screen-filter-editor');
});

document.getElementById('btn-save-filter')?.addEventListener('click', async () => {
    const name = document.getElementById('filter-name-input').value.trim();
    const rulesText = document.getElementById('filter-rules-input').value.trim();

    if (!name) {
        alert('Введіть назву фільтра');
        return;
    }

    if (!rulesText) {
        alert('Введіть правила фільтра');
        return;
    }

    const parsed = parseFilterList(rulesText);

    if (parsed.networkRules.length === 0 && parsed.cosmeticRules.length === 0) {
        alert('Не знайдено валідних правил');
        return;
    }

    const data = await api.storage.local.get('userFilters');
    let filters = data.userFilters || [];

    const filterData = {
        name: name,
        enabled: true,
        rules: parsed.networkRules,
        cosmeticRules: parsed.cosmeticRules,
        count: parsed.networkRules.length + parsed.cosmeticRules.length,
        isPreinstalled: false
    };

    if (editingFilterIndex !== null) {
        filters[editingFilterIndex] = filterData;
    } else {
        filters.push(filterData);
    }

    await api.storage.local.set({ userFilters: filters });
    api.runtime.sendMessage({ type: "SYNC_RULES" });

    showScreen('screen-filters');
    loadAndRenderFilters();
});

function convertRulesToText(filter) {
    let text = '';

    if (filter.cosmeticRules && filter.cosmeticRules.length > 0) {
        filter.cosmeticRules.forEach(rule => {
            if (rule.domains && rule.domains.length > 0) {
                text += rule.domains.join(',') + '##' + rule.selector + '\n';
            } else {
                text += '##' + rule.selector + '\n';
            }
        });
    }

    if (filter.rules && filter.rules.length > 0) {
        filter.rules.forEach(rule => {
            if (rule.condition && rule.condition.urlFilter) {
                text += '||' + rule.condition.urlFilter + '\n';
            }
        });
    }

    return text.trim();
}