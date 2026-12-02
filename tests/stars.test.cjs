const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const source = readFileSync(`${__dirname}/../src/stars.js`, 'utf8');
const badge = 'https://img.shields.io/github/stars/void-linux/xbps?label=Stars&color=green';
const markdown = `# Awesome Stars
# Void Linux related

(Not removed from Contents)
- ![Stars](${badge}) [void-linux/xbps](https://github.com/void-linux/xbps) - Package manager
- [owner/no-description](https://github.com/owner/no-description) -

## Contents
- [not/void](https://github.com/not/void) - Must not appear
## Shell
- [also/excluded](https://github.com/also/excluded) - Must not appear
`;

function setup(fetch) {
    class Element {
        constructor(tag) {
            this.tag = tag;
            this.children = [];
            this.textContent = '';
        }
        append(...children) { this.children.push(...children); }
        replaceChildren(fragment) { this.children = fragment.children; }
    }
    const status = new Element('p');
    const list = new Element('ul');
    const listeners = {};
    const context = vm.createContext({
        fetch,
        AbortSignal,
        document: {
            getElementById: id => ({ 'stars-status': status, 'stars-list': list })[id],
            createElement: tag => new Element(tag),
            createDocumentFragment: () => new Element('fragment'),
            addEventListener: (event, listener) => { listeners[event] = listener; }
        }
    });
    vm.runInContext(source, context);
    return { context, status, list, load: listeners.DOMContentLoaded };
}

test('parses only the opening Void section, preserving badges and descriptions', () => {
    const { context } = setup();
    const repositories = context.parseVoidStars(markdown.replaceAll('\n', '\r\n'));
    assert.deepEqual(JSON.parse(JSON.stringify(repositories)), [
        { badge, name: 'void-linux/xbps', url: 'https://github.com/void-linux/xbps', description: 'Package manager' },
        { name: 'owner/no-description', url: 'https://github.com/owner/no-description', description: '' }
    ]);
});

test('rejects missing or empty sections instead of including unrelated stars', () => {
    const { context } = setup();
    assert.throws(() => context.parseVoidStars('# Shell\n- [a/b](https://github.com/a/b)'), /section not found/);
    assert.throws(() => context.parseVoidStars('# Void Linux related\n## Contents\n- [a/b](https://github.com/a/b)'), /No Void Linux/);
});

test('rejects unsafe repository URLs', () => {
    const { context } = setup();
    assert.throws(() => context.parseVoidStars('# Void Linux related\n- [unsafe](javascript:alert(1))'), /No Void Linux/);
});

test('loads the latest README and renders links without interpreting descriptions as HTML', async () => {
    const { load, status, list } = setup(async (url, options) => {
        assert.equal(url, 'https://raw.githubusercontent.com/zen0bit/awesome-stars/main/README.md');
        assert.equal(options.cache, 'no-cache');
        assert.ok(options.signal instanceof AbortSignal);
        return { ok: true, text: async () => markdown.replace('Package manager', '<img src=x onerror=alert(1)>') };
    });
    await load();
    assert.equal(list.children.length, 2);
    const [image, space, link, description] = list.children[0].children;
    assert.equal(image.src, badge);
    assert.equal(image.loading, 'lazy');
    assert.equal(space, ' ');
    assert.equal(link.href, 'https://github.com/void-linux/xbps');
    assert.equal(link.textContent, 'void-linux/xbps');
    assert.equal(description, ' — <img src=x onerror=alert(1)>');
    assert.match(status.textContent, /^2 Void Linux related repositories/);
});

test('shows a useful fallback for network, HTTP, timeout and parsing failures', async () => {
    const failures = [
        async () => { throw new Error('Offline'); },
        async () => ({ ok: false, status: 404 }),
        async () => { throw new DOMException('Timed out', 'TimeoutError'); },
        async () => ({ ok: true, text: async () => '# Wrong section' })
    ];
    for (const fetch of failures) {
        const { load, status, list } = setup(fetch);
        await load();
        assert.equal(list.children.length, 0);
        assert.match(status.textContent, /Could not load.*GitHub source link/);
    }
});
