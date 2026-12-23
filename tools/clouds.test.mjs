import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../vendor/three.module.js';
import { sky } from '../src/district.js';

test('sky uses one wrapping linear cloud field that drifts with the exhibition clock', async () => {
  const group = new T.Group();
  const field = new T.Texture();
  const drift = await sky(group, {
    async loadAsync(url) {
      assert.equal(url, './assets/clouds.png');
      const png = readFileSync(new URL('../assets/clouds.png', import.meta.url));
      const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
      assert.equal(height / width, 78.75 / 360);
      assert.equal(png[25], 2); // RGB, no alpha conversion of the baked light channels.
      return field;
    },
  });
  assert.equal(field.wrapS, T.RepeatWrapping);
  assert.equal(field.colorSpace, T.NoColorSpace);
  const { material } = group.children[0];
  assert.equal(material.uniforms.banks.value, field);
  assert.equal(material.depthWrite, false);
  assert.equal(material.uniforms.clock.value, 0);
  drift(18.5);
  assert.equal(material.uniforms.clock.value, 18.5);
});
