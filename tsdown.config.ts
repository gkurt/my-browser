import { defineConfig } from 'tsdown';

// One script per helper that bin/my-browser runs with Node.
export default defineConfig({
  entry: {
    stealth: 'src/stealth.ts',
    recorder: 'src/recorder.ts',
    type: 'src/type.ts',
  },
  format: 'esm',
  platform: 'node',
  fixedExtension: true,
  dts: false,
});
