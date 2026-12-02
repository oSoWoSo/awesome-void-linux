// Only parse the curated opening section, not the language-based lists below it.
function parseVoidStars(markdown) {
    const lines = markdown.split(/\r?\n/);
    const heading = lines.findIndex(line => /^#\s+Void Linux related\s*$/i.test(line));
    if (heading === -1) throw new Error('Void Linux section not found');

    const repositories = [];
    for (const line of lines.slice(heading + 1)) {
        if (/^#{1,6}\s+/.test(line)) break;
        const match = line.trim().match(/^-\s+(?:!\[[^\]]*\]\((https:\/\/img\.shields\.io\/github\/stars\/[^)\s]+)\)\s+)?\[([^\]]+)\]\((https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/?\)(?:\s+-\s*(.*))?$/);
        if (!match) continue;
        repositories.push({ badge: match[1], name: match[2], url: match[3], description: match[4] || '' });
    }
    if (!repositories.length) throw new Error('No Void Linux repositories found');
    return repositories;
}

async function loadVoidStars() {
    const status = document.getElementById('stars-status');
    const list = document.getElementById('stars-list');
    if (!status || !list) return;

    try {
        const response = await fetch('https://raw.githubusercontent.com/zen0bit/awesome-stars/main/README.md', {
            cache: 'no-cache',
            signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const repositories = parseVoidStars(await response.text());
        const fragment = document.createDocumentFragment();
        for (const repository of repositories) {
            const item = document.createElement('li');
            if (repository.badge) {
                const badge = document.createElement('img');
                badge.src = repository.badge;
                badge.alt = 'Stars';
                badge.loading = 'lazy';
                item.append(badge, ' ');
            }
            const link = document.createElement('a');
            link.href = repository.url;
            link.textContent = repository.name;
            item.append(link);
            if (repository.description) item.append(` — ${repository.description}`);
            fragment.append(item);
        }
        list.replaceChildren(fragment);
        status.textContent = `${repositories.length} Void Linux related repositories, loaded from awesome-stars.`;
    } catch {
        status.textContent = 'Could not load starred repositories. Please reload this page or use the GitHub source link above.';
    }
}

document.addEventListener('DOMContentLoaded', loadVoidStars);
