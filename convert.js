
// НЕ ВИКОРИСТОВУЄТЬСЯ В РОЗШИРЕННІ
// СКРИПТ ДЛЯ ПЕРЕТВОРЕННЯ ГОТОВИХ СПИСКІВ У ФОРМАТ JSON

const fs = require('fs');
const path = require('path');

const { parseFilterList } = require('./parser.js');

const FILTERS_DIR = path.join(__dirname, 'filters');
const OUTPUT_DIR = path.join(__dirname, 'rulesets');

if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR);
}

fs.readdir(FILTERS_DIR, (err, files) => {
    if (err) {
        console.error("Error reading filters directory:", err);
        return;
    }

    files.forEach(file => {
        if (!file.endsWith('.txt')) return;

        const filePath = path.join(FILTERS_DIR, file);
        const content = fs.readFileSync(filePath, 'utf8');

        console.log(`Converting ${file}...`);

        const parsed = parseFilterList(content);

        // 1. Зберігаємо Мережеві правила (DNR)
        const dnrRules = parsed.networkRules.map(r => ({
            id: r.id,
            priority: r.priority,
            action: r.action,
            condition: r.condition
        }));

        const outputFilename = file.replace('.txt', '.json');
        const outputPath = path.join(OUTPUT_DIR, outputFilename);

        fs.writeFileSync(outputPath, JSON.stringify(dnrRules, null, 2));

        // 2. Зберігаємо Косметичні правила (Опціонально)
        if (parsed.cosmeticRules.length > 0) {
            const cosmeticFilename = file.replace('.txt', '_cosmetic.json');
            const cosmeticPath = path.join(OUTPUT_DIR, cosmeticFilename);
            fs.writeFileSync(cosmeticPath, JSON.stringify(parsed.cosmeticRules, null, 2));
            console.log(`Saved ${parsed.cosmeticRules.length} cosmetic rules to ${cosmeticFilename}`);
        }

        console.log(`Saved ${dnrRules.length} network rules to ${outputFilename}`);
    });

    console.log("\ndone!");
});