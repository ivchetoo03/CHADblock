function parseFilterList(text, startId = 1) {
    const lines = text.split('\n');
    const networkRules = [];
    const cosmeticRules = [];
    let currentId = startId;

    for (let line of lines) {
        line = line.trim();
        if (!line || line.startsWith('!') || line.startsWith('[')) continue;

        if (line.includes('##') || line.includes('#@#')) {
            const isException = line.includes('#@#');
            const separator = isException ? '#@#' : '##';
            const parts = line.split(separator);
            const domains = parts[0];
            const selector = parts[1];

            if (selector) {
                cosmeticRules.push({
                    domains: domains ? domains.split(',') : [],
                    selector: selector,
                    type: isException ? 'exception' : 'block'
                });
            }
            continue;
        }

        let isAllowRule = false;
        if (line.startsWith('@@')) {
            isAllowRule = true;
            line = line.substring(2);
        }

        let domainPart = line;
        let optionsPart = "";

        if (line.includes('$')) {
            const parts = line.split('$');
            domainPart = parts[0];
            optionsPart = parts[1];
        }

        let urlFilter = domainPart;
        if (domainPart.startsWith('||')) {
            urlFilter = domainPart.substring(2);
        } else if (domainPart.startsWith('|')) {
            urlFilter = domainPart.substring(1);
        }

        if (urlFilter.endsWith('^')) {
            urlFilter = urlFilter.substring(0, urlFilter.length - 1);
        } else if (urlFilter.endsWith('|')) {
            urlFilter = urlFilter.substring(0, urlFilter.length - 1);
        }

        if (/[^\x00-\x7F]/.test(urlFilter)) {
            continue;
        }

        if (urlFilter.length > 2) {
            const rule = {
                id: currentId++,
                priority: isAllowRule ? 5 : 1,
                action: { type: isAllowRule ? "allow" : "block" },
                condition: {
                    urlFilter: urlFilter,
                    resourceTypes: ["main_frame", "sub_frame", "script", "image", "xmlhttprequest", "media", "websocket", "other"]
                }
            };

            if (optionsPart) {
                const options = optionsPart.split(',');

                if (options.includes('third-party')) {
                    rule.condition.domainType = "thirdParty";
                }
                if (options.includes('first-party')) {
                    rule.condition.domainType = "firstParty";
                }

                const specificTypes = [];
                if (options.includes('script')) specificTypes.push('script');
                if (options.includes('image')) specificTypes.push('image');
                if (options.includes('stylesheet')) specificTypes.push('stylesheet');
                if (options.includes('subdocument')) specificTypes.push('sub_frame');
                if (options.includes('xmlhttprequest')) specificTypes.push('xmlhttprequest');
                if (options.includes('media')) specificTypes.push('media');

                if (specificTypes.length > 0) {
                    rule.condition.resourceTypes = specificTypes;
                }

                const domainOpt = options.find(o => o.startsWith('domain='));
                if (domainOpt) {
                    const domains = domainOpt.split('=')[1].split('|');
                    const included = domains.filter(d => !d.startsWith('~'));
                    const excluded = domains.filter(d => d.startsWith('~')).map(d => d.substring(1));

                    if (included.length > 0) rule.condition.initiatorDomains = included;
                    if (excluded.length > 0) rule.condition.excludedInitiatorDomains = excluded;
                }
            }

            networkRules.push(rule);
        }
    }

    return { networkRules, cosmeticRules, nextId: currentId };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseFilterList };
}
