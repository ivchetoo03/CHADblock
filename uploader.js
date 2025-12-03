const dropArea = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const browseBtn = document.querySelector('.browse-btn');
const statusTxt = document.getElementById('status');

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

function handleFile(file) {
    if (!file || !file.name.endsWith('.txt')) {
        statusTxt.innerText = "Тільки .txt файли!";
        return;
    }
    statusTxt.innerText = "Обробка...";

    const reader = new FileReader();
    reader.onload = async (event) => {
        const parsed = parseFilterList(event.target.result);

        if (parsed.networkRules.length === 0 && parsed.cosmeticRules.length === 0) {
            statusTxt.innerText = "Файл порожній або формат невірний";
            return;
        }

        const api = typeof browser !== 'undefined' ? browser : chrome;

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
                statusTxt.innerText = `Додано!`;
                statusTxt.style.color = "green";
                setTimeout(() => window.close(), 1000);
            });
        });
    };
    reader.readAsText(file);
}
