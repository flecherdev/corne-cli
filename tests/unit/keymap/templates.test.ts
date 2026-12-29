// Bundled template helper tests

import { keymapGenerator } from '../../../src/core/keymap/generator';
import { listBundledTemplates, loadBundledTemplate, getTemplatesDir } from '../../../src/core/keymap/templates';

describe('bundled templates', () => {
  it('resolves the templates dir independent of process.cwd()', () => {
    const dir = getTemplatesDir();
    expect(dir.replace(/\\/g, '/')).toMatch(/\/templates$/);
  });

  it('lists bundled templates with name, description and layer names', async () => {
    const templates = await listBundledTemplates();

    expect(templates.length).toBeGreaterThan(0);
    const qwerty = templates.find((t) => t.name === 'qwerty');
    expect(qwerty).toBeDefined();
    expect(qwerty?.layerNames.length).toBeGreaterThan(0);

    const names = templates.map((t) => t.name);
    expect(names).toEqual([...names].sort());
  });

  it('loads a bundled template by name', async () => {
    const keymap = await loadBundledTemplate('qwerty');
    expect(keymap.layers.length).toBeGreaterThan(0);
  });

  it('rejects when the template does not exist', async () => {
    await expect(loadBundledTemplate('does-not-exist')).rejects.toThrow();
  });

  it('only uses keycodes QMK knows, so none becomes a dead key', async () => {
    const templates = (await listBundledTemplates()).filter((t) => t.layerNames.length > 0);
    for (const { name } of templates) {
      expect([name, keymapGenerator.findUntranslatableKeycodes(await loadBundledTemplate(name))]).toEqual([name, []]);
    }
  });
});
